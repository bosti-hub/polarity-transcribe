//! macOS audio helpers: Core Audio Global Process Tap (`CATapDescription` on macOS 14.2+,
//! avoiding cpal's duplex-device bug and capturing all apps regardless of output device),
//! default-device and sample-rate property listeners, and device transport detection.

use super::{Chunk, DeviceTransport, Shared};
use crate::fsutil::f32_to_i16;
use anyhow::{bail, Result};
use cpal::traits::DeviceTrait;
use objc2::AnyThread;
use objc2_core_audio::{
    kAudioAggregateDeviceIsPrivateKey, kAudioAggregateDeviceNameKey,
    kAudioAggregateDeviceTapAutoStartKey, kAudioAggregateDeviceTapListKey,
    kAudioAggregateDeviceUIDKey, kAudioDevicePropertyDeviceIsAlive, kAudioDevicePropertyDeviceUID,
    kAudioDevicePropertyNominalSampleRate, kAudioDevicePropertyStreams,
    kAudioDevicePropertyTransportType, kAudioDeviceTransportTypeAggregate,
    kAudioDeviceTransportTypeBluetooth, kAudioDeviceTransportTypeBluetoothLE,
    kAudioDeviceTransportTypeBuiltIn, kAudioDeviceTransportTypeUSB,
    kAudioDeviceTransportTypeVirtual, kAudioHardwareNoError,
    kAudioHardwarePropertyDefaultInputDevice, kAudioHardwarePropertyDefaultOutputDevice,
    kAudioHardwarePropertyDevices, kAudioHardwarePropertyPlugInList,
    kAudioHardwarePropertyProcessObjectList, kAudioHardwarePropertyTranslatePIDToProcessObject,
    kAudioObjectPropertyElementMain, kAudioObjectPropertyScopeGlobal,
    kAudioObjectPropertyScopeOutput, kAudioObjectSystemObject, kAudioPlugInPropertyBundleID,
    kAudioPlugInPropertyDeviceList, kAudioProcessPropertyBundleID,
    kAudioSubTapDriftCompensationKey, kAudioSubTapUIDKey, kAudioTapPropertyFormat,
    AudioDeviceCreateIOProcID, AudioDeviceDestroyIOProcID, AudioDeviceID, AudioDeviceIOProcID,
    AudioDeviceStart, AudioDeviceStop, AudioHardwareCreateAggregateDevice,
    AudioHardwareCreateProcessTap, AudioHardwareDestroyAggregateDevice,
    AudioHardwareDestroyProcessTap, AudioObjectAddPropertyListener, AudioObjectGetPropertyData,
    AudioObjectGetPropertyDataSize, AudioObjectID, AudioObjectPropertyAddress,
    AudioObjectRemovePropertyListener, CATapDescription, CATapMuteBehavior,
};
use objc2_core_audio_types::{
    kAudioFormatFlagIsFloat, AudioBuffer, AudioBufferList, AudioStreamBasicDescription,
    AudioTimeStamp,
};
use objc2_core_foundation::{
    kCFAllocatorDefault, kCFTypeArrayCallBacks, kCFTypeDictionaryKeyCallBacks,
    kCFTypeDictionaryValueCallBacks, CFArray, CFDictionary, CFMutableDictionary, CFRetained,
    CFString,
};
use objc2_foundation::{NSArray, NSNumber, NSString};
use std::collections::HashMap;
use std::ffi::{c_void, CStr};
use std::mem::{self, MaybeUninit};
use std::ptr::{self, NonNull};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, OnceLock, RwLock};
use std::time::Instant;

static TAP_COUNTER: AtomicU32 = AtomicU32::new(0);

fn next_handle_id(counter: &AtomicUsize) -> usize {
    loop {
        let id = counter.fetch_add(1, Ordering::Relaxed);
        if id != 0 {
            return id;
        }
    }
}

fn os_err(status: i32, ctx: &str) -> anyhow::Error {
    anyhow::anyhow!("{ctx} (Core Audio error {status})")
}

/// Reads a variable-length `AudioObjectID` array property from a Core Audio object.
fn get_object_id_list(object_id: AudioObjectID, selector: u32) -> Vec<AudioObjectID> {
    let addr = AudioObjectPropertyAddress {
        mSelector: selector,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain,
    };
    let mut size = 0u32;
    let status = unsafe {
        AudioObjectGetPropertyDataSize(
            object_id,
            NonNull::from(&addr),
            0,
            ptr::null(),
            NonNull::from(&mut size),
        )
    };
    if status != kAudioHardwareNoError || size == 0 {
        return Vec::new();
    }
    let count = size as usize / mem::size_of::<AudioObjectID>();
    if count == 0 {
        return Vec::new();
    }
    let mut ids = vec![0 as AudioObjectID; count];
    let mut out_size = (count * mem::size_of::<AudioObjectID>()) as u32;
    let status = unsafe {
        AudioObjectGetPropertyData(
            object_id,
            NonNull::from(&addr),
            0,
            ptr::null(),
            NonNull::from(&mut out_size),
            NonNull::new(ids.as_mut_ptr()).unwrap().cast(),
        )
    };
    if status != kAudioHardwareNoError {
        return Vec::new();
    }
    ids.truncate(out_size as usize / mem::size_of::<AudioObjectID>());
    ids
}

/// Reads an owned `CFString` property from a Core Audio object.
fn get_cfstring_property(object_id: AudioObjectID, selector: u32) -> Option<String> {
    let addr = AudioObjectPropertyAddress {
        mSelector: selector,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain,
    };
    let mut value: *mut CFString = ptr::null_mut();
    let mut size = mem::size_of::<*mut CFString>() as u32;
    let status = unsafe {
        AudioObjectGetPropertyData(
            object_id,
            NonNull::from(&addr),
            0,
            ptr::null(),
            NonNull::from(&mut size),
            NonNull::from(&mut value).cast(),
        )
    };
    if status != kAudioHardwareNoError || value.is_null() {
        return None;
    }
    let retained = unsafe { CFRetained::from_raw(NonNull::new(value).unwrap()) };
    Some(retained.to_string())
}

/// Lists all Core Audio device IDs currently known to the HAL.
fn all_device_ids() -> Vec<AudioDeviceID> {
    get_object_id_list(kAudioObjectSystemObject as AudioObjectID, kAudioHardwarePropertyDevices)
}

fn device_uid(id: AudioDeviceID) -> Option<String> {
    get_cfstring_property(id, kAudioDevicePropertyDeviceUID)
}

fn device_has_output_streams(dev_id: AudioDeviceID) -> bool {
    let addr = AudioObjectPropertyAddress {
        mSelector: kAudioDevicePropertyStreams,
        mScope: kAudioObjectPropertyScopeOutput,
        mElement: kAudioObjectPropertyElementMain,
    };
    let mut size = 0u32;
    let status = unsafe {
        AudioObjectGetPropertyDataSize(
            dev_id,
            NonNull::from(&addr),
            0,
            ptr::null(),
            NonNull::from(&mut size),
        )
    };
    status == kAudioHardwareNoError && size >= mem::size_of::<AudioObjectID>() as u32
}

fn find_device_by_uid(target_uid: &str) -> Option<AudioDeviceID> {
    all_device_ids().into_iter().find(|&id| device_uid(id).as_deref() == Some(target_uid))
}

/// Classifies a Core Audio device by `kAudioDevicePropertyTransportType`.
pub(super) fn device_transport(device: &cpal::Device) -> DeviceTransport {
    let Ok(id) = device.id() else {
        return DeviceTransport::Other;
    };
    let Some(dev_id) = find_device_by_uid(id.id()) else {
        return DeviceTransport::Other;
    };
    let addr = AudioObjectPropertyAddress {
        mSelector: kAudioDevicePropertyTransportType,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain,
    };
    let mut transport = 0u32;
    let mut size = mem::size_of::<u32>() as u32;
    let status = unsafe {
        AudioObjectGetPropertyData(
            dev_id,
            NonNull::from(&addr),
            0,
            ptr::null(),
            NonNull::from(&mut size),
            NonNull::from(&mut transport).cast(),
        )
    };
    if status != kAudioHardwareNoError {
        return DeviceTransport::Other;
    }
    #[allow(non_upper_case_globals)]
    match transport {
        kAudioDeviceTransportTypeBuiltIn => DeviceTransport::BuiltIn,
        kAudioDeviceTransportTypeBluetooth | kAudioDeviceTransportTypeBluetoothLE => DeviceTransport::Bluetooth,
        kAudioDeviceTransportTypeUSB => DeviceTransport::Usb,
        kAudioDeviceTransportTypeVirtual | kAudioDeviceTransportTypeAggregate => DeviceTransport::Virtual,
        _ => DeviceTransport::Other,
    }
}

/// Known macOS system-audio routers, EQs, and virtual mixers that capture audio from a virtual
/// HAL output device and replay it ~20-40 ms later to physical speakers/headphones. Including
/// these processes in a Global Process Tap captures every app twice (original + delayed copy),
/// producing a hollow comb-filter echo that degrades transcription.
const KNOWN_AUDIO_ROUTER_PREFIXES: &[&str] = &[
    "com.bitgapp.eqmac",
    "com.globaldelight.boom3d",
    "com.globaldelight.boom2",
    "com.bearisdriving.bgm",
    "com.rogueamoeba.soundsource",
    "com.rogueamoeba.loopback",
    "com.rogueamoeba.audiohijack",
    "com.sonarworks.soundid",
    "com.sonarworks.reference",
    "com.rode.rodeconnect",
    "com.elgato.wavelink",
    "com.gingeraudio.groundcontrol",
    "com.gingeraudio.caster",
    "com.staticz.soundcontrol",
    "com.fxsound",
    "com.prosofteng.hear",
    "ai.krisp.krispmac",
    "com.krisp.krispmac",
];

const HAL_DRIVER_SUFFIXES: &[&str] = &[
    ".driver",
    ".hal",
    ".plugin",
    ".serverplugin",
    ".audio",
    ".audiodevice",
    ".virtualdriver",
    ".virtualaudio",
    ".dext",
];

/// Derives the companion app bundle prefix of a third-party HAL plugin driver (for example
/// `com.bitgapp.eqmac.driver` -> `com.bitgapp.eqmac`). Requires at least 3 dot-separated
/// components so broad vendor prefixes like `com.microsoft` or `com.uaudio` never match.
fn plugin_companion_prefix(plugin_bundle_id: &str) -> Option<String> {
    let lower = plugin_bundle_id.trim().to_ascii_lowercase();
    if lower.is_empty() || lower.starts_with("com.apple.") {
        return None;
    }
    for suffix in HAL_DRIVER_SUFFIXES {
        if let Some(base) = lower.strip_suffix(suffix) {
            if base.split('.').filter(|s| !s.is_empty()).count() >= 3 {
                return Some(base.to_string());
            }
            return None;
        }
    }
    None
}

fn matches_bundle_prefix(bundle_lower: &str, prefix: &str) -> bool {
    bundle_lower == prefix
        || bundle_lower
            .strip_prefix(prefix)
            .is_some_and(|rest| rest.starts_with('.') || rest.starts_with('-'))
}

fn is_audio_router_bundle(bundle_id: &str, plugin_prefixes: &[String]) -> bool {
    let lower = bundle_id.trim().to_ascii_lowercase();
    if lower.is_empty() || lower.starts_with("com.apple.") {
        return false;
    }
    KNOWN_AUDIO_ROUTER_PREFIXES.iter().any(|&p| matches_bundle_prefix(&lower, p))
        || plugin_prefixes.iter().any(|p| matches_bundle_prefix(&lower, p))
}

fn third_party_output_plugin_prefixes() -> Vec<String> {
    let mut prefixes = Vec::new();
    for plugin_id in get_object_id_list(kAudioObjectSystemObject as AudioObjectID, kAudioHardwarePropertyPlugInList) {
        let Some(bundle) = get_cfstring_property(plugin_id, kAudioPlugInPropertyBundleID) else {
            continue;
        };
        let Some(prefix) = plugin_companion_prefix(&bundle) else {
            continue;
        };
        let has_output = get_object_id_list(plugin_id, kAudioPlugInPropertyDeviceList)
            .into_iter()
            .any(device_has_output_streams);
        if has_output && !prefixes.contains(&prefix) {
            prefixes.push(prefix);
        }
    }
    prefixes
}

/// Finds Core Audio process objects belonging to active audio-router / EQ relay apps so the
/// Global Process Tap can exclude their delayed re-emitted output streams.
fn router_process_objects() -> Vec<AudioObjectID> {
    let plugin_prefixes = third_party_output_plugin_prefixes();
    let mut out = Vec::new();
    for proc_obj in get_object_id_list(kAudioObjectSystemObject as AudioObjectID, kAudioHardwarePropertyProcessObjectList) {
        let Some(bundle) = get_cfstring_property(proc_obj, kAudioProcessPropertyBundleID) else {
            continue;
        };
        if is_audio_router_bundle(&bundle, &plugin_prefixes) {
            out.push(proc_obj);
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

/// Looks up our own Core Audio process object ID so a live tap can exclude Polarity Transcribe.
fn own_process_object() -> Option<AudioObjectID> {
    let addr = AudioObjectPropertyAddress {
        mSelector: kAudioHardwarePropertyTranslatePIDToProcessObject,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain,
    };
    let pid = std::process::id() as i32;
    let mut proc_obj: AudioObjectID = 0;
    let mut size = mem::size_of::<AudioObjectID>() as u32;
    let status = unsafe {
        AudioObjectGetPropertyData(
            kAudioObjectSystemObject as AudioObjectID,
            NonNull::from(&addr),
            mem::size_of::<i32>() as u32,
            (&pid as *const i32).cast::<c_void>(),
            NonNull::from(&mut size),
            NonNull::from(&mut proc_obj).cast(),
        )
    };
    if status == kAudioHardwareNoError && proc_obj != 0 {
        Some(proc_obj)
    } else {
        None
    }
}

fn to_cfstring(cstr: &'static CStr) -> CFRetained<CFString> {
    unsafe { CFString::with_c_string(kCFAllocatorDefault, cstr.as_ptr(), 0x0800_0100 /* UTF8 */) }.unwrap()
}

fn make_aggregate_properties(tap_uid: &NSString, agg_uid: &str, agg_name: &str) -> CFRetained<CFDictionary> {
    unsafe {
        let tap_dict = CFMutableDictionary::new(
            kCFAllocatorDefault,
            2,
            &kCFTypeDictionaryKeyCallBacks,
            &kCFTypeDictionaryValueCallBacks,
        )
        .unwrap();
        let k_uid = to_cfstring(kAudioSubTapUIDKey);
        let k_drift = to_cfstring(kAudioSubTapDriftCompensationKey);
        let yes = NSNumber::initWithBool(NSNumber::alloc(), true);
        let no = NSNumber::initWithBool(NSNumber::alloc(), false);
        CFMutableDictionary::set_value(
            Some(tap_dict.as_ref()),
            (&*k_uid as *const CFString).cast::<c_void>(),
            (tap_uid as *const NSString).cast::<c_void>(),
        );
        CFMutableDictionary::set_value(
            Some(tap_dict.as_ref()),
            (&*k_drift as *const CFString).cast::<c_void>(),
            (&*yes as *const NSNumber).cast::<c_void>(),
        );

        let tap_ptr: *const c_void = (&*tap_dict as *const CFMutableDictionary).cast::<c_void>();
        let taps_ptrs = [tap_ptr];
        let taps = CFArray::new(
            kCFAllocatorDefault,
            taps_ptrs.as_ptr() as *mut *const c_void,
            1,
            &kCFTypeArrayCallBacks,
        )
        .unwrap();

        let agg = CFMutableDictionary::new(
            kCFAllocatorDefault,
            5,
            &kCFTypeDictionaryKeyCallBacks,
            &kCFTypeDictionaryValueCallBacks,
        )
        .unwrap();
        let k_name = to_cfstring(kAudioAggregateDeviceNameKey);
        let v_name = CFString::from_str(agg_name);
        let k_agg_uid = to_cfstring(kAudioAggregateDeviceUIDKey);
        let v_agg_uid = CFString::from_str(agg_uid);
        let k_tap_list = to_cfstring(kAudioAggregateDeviceTapListKey);
        let k_auto_start = to_cfstring(kAudioAggregateDeviceTapAutoStartKey);
        let k_private = to_cfstring(kAudioAggregateDeviceIsPrivateKey);

        CFMutableDictionary::set_value(
            Some(agg.as_ref()),
            (&*k_name as *const CFString).cast::<c_void>(),
            (&*v_name as *const CFString).cast::<c_void>(),
        );
        CFMutableDictionary::set_value(
            Some(agg.as_ref()),
            (&*k_agg_uid as *const CFString).cast::<c_void>(),
            (&*v_agg_uid as *const CFString).cast::<c_void>(),
        );
        CFMutableDictionary::set_value(
            Some(agg.as_ref()),
            (&*k_tap_list as *const CFString).cast::<c_void>(),
            (&*taps as *const CFArray).cast::<c_void>(),
        );
        // Disable tapautostart: with `true`, Core Audio parks an autostart context waiting for
        // system audio playback, which wedges subsequent `BuiltInMicrophoneDevice` IO starts with
        // `Error: 0x3C` (ETIMEDOUT) on Apple Silicon Macs while system audio is silent.
        CFMutableDictionary::set_value(
            Some(agg.as_ref()),
            (&*k_auto_start as *const CFString).cast::<c_void>(),
            (&*no as *const NSNumber).cast::<c_void>(),
        );
        CFMutableDictionary::set_value(
            Some(agg.as_ref()),
            (&*k_private as *const CFString).cast::<c_void>(),
            (&*yes as *const NSNumber).cast::<c_void>(),
        );
        CFRetained::cast_unchecked::<CFDictionary>(agg)
    }
}

struct TapCallbackCtx {
    tx: mpsc::Sender<Chunk>,
    shared: Arc<Shared>,
    started: Arc<OnceLock<Instant>>,
    last_audio_ms: Arc<AtomicU64>,
    running: AtomicBool,
    is_float: bool,
    bits_per_channel: u32,
}

static NEXT_TAP_CALLBACK_ID: AtomicUsize = AtomicUsize::new(1);

fn tap_registry() -> &'static RwLock<HashMap<usize, Arc<TapCallbackCtx>>> {
    static REGISTRY: OnceLock<RwLock<HashMap<usize, Arc<TapCallbackCtx>>>> = OnceLock::new();
    REGISTRY.get_or_init(|| RwLock::new(HashMap::new()))
}

unsafe fn process_tap_buffers(ctx: &TapCallbackCtx, in_input_data: NonNull<AudioBufferList>) {
    let Some(t0) = ctx.started.get() else {
        return;
    };
    let wall = t0.elapsed().as_secs_f64();
    let abl = in_input_data.as_ptr();
    let n_buffers = ptr::read_unaligned(ptr::addr_of!((*abl).mNumberBuffers)) as usize;
    if n_buffers == 0 {
        return;
    }
    let first_buf = ptr::addr_of!((*abl).mBuffers) as *const AudioBuffer;

    let mut samples = Vec::new();
    let mut peak = 0f32;

    if ctx.is_float && ctx.bits_per_channel == 32 {
        if n_buffers == 1 {
            let buf = ptr::read_unaligned(first_buf);
            if !buf.mData.is_null() && buf.mDataByteSize > 0 {
                let ch = buf.mNumberChannels.max(1) as usize;
                let total = buf.mDataByteSize as usize / mem::size_of::<f32>();
                let ptr = buf.mData as *const f32;
                if total >= ch && ptr.is_aligned() {
                    let data = std::slice::from_raw_parts(ptr, total);
                    let scale = 1.0 / ch as f32;
                    samples.reserve(total / ch);
                    for frame in data.chunks_exact(ch) {
                        let v = frame.iter().copied().sum::<f32>() * scale;
                        peak = peak.max(v.abs());
                        samples.push(f32_to_i16(v));
                    }
                }
            }
        } else {
            // Non-interleaved: one f32 buffer per channel.
            let b0 = ptr::read_unaligned(first_buf);
            let frames = if !b0.mData.is_null() { b0.mDataByteSize as usize / mem::size_of::<f32>() } else { 0 };
            if frames > 0 {
                samples.reserve(frames);
                let scale = 1.0 / n_buffers as f32;
                for i in 0..frames {
                    let mut sum = 0f32;
                    for b in 0..n_buffers {
                        let buf = ptr::read_unaligned(first_buf.add(b));
                        let len = buf.mDataByteSize as usize / mem::size_of::<f32>();
                        if !buf.mData.is_null() && i < len {
                            sum += ptr::read_unaligned((buf.mData as *const f32).add(i));
                        }
                    }
                    let v = sum * scale;
                    peak = peak.max(v.abs());
                    samples.push(f32_to_i16(v));
                }
            }
        }
    } else if !ctx.is_float && ctx.bits_per_channel == 16 {
        if n_buffers == 1 {
            let buf = ptr::read_unaligned(first_buf);
            if !buf.mData.is_null() && buf.mDataByteSize > 0 {
                let ch = buf.mNumberChannels.max(1) as usize;
                let total = buf.mDataByteSize as usize / mem::size_of::<i16>();
                let ptr = buf.mData as *const i16;
                if total >= ch && ptr.is_aligned() {
                    let data = std::slice::from_raw_parts(ptr, total);
                    samples.reserve(total / ch);
                    for frame in data.chunks_exact(ch) {
                        let sum: i32 = frame.iter().map(|&x| x as i32).sum();
                        let avg = (sum / ch as i32) as i16;
                        peak = peak.max((avg as f32 / 32768.0).abs());
                        samples.push(avg);
                    }
                }
            }
        } else {
            // Non-interleaved: one i16 buffer per channel.
            let b0 = ptr::read_unaligned(first_buf);
            let frames = if !b0.mData.is_null() { b0.mDataByteSize as usize / mem::size_of::<i16>() } else { 0 };
            if frames > 0 {
                samples.reserve(frames);
                for i in 0..frames {
                    let mut sum = 0i32;
                    for b in 0..n_buffers {
                        let buf = ptr::read_unaligned(first_buf.add(b));
                        let len = buf.mDataByteSize as usize / mem::size_of::<i16>();
                        if !buf.mData.is_null() && i < len {
                            sum += ptr::read_unaligned((buf.mData as *const i16).add(i)) as i32;
                        }
                    }
                    let avg = (sum / n_buffers as i32) as i16;
                    peak = peak.max((avg as f32 / 32768.0).abs());
                    samples.push(avg);
                }
            }
        }
    }

    if !samples.is_empty() {
        ctx.shared.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
        ctx.shared.frames.fetch_add(samples.len() as u64, Ordering::Relaxed);
        ctx.last_audio_ms.store((wall * 1000.0) as u64, Ordering::Relaxed);
        let _ = ctx.tx.send(Chunk { wall, samples });
    }
}

unsafe extern "C-unwind" fn tap_io_proc(
    _device: AudioObjectID,
    _now: NonNull<AudioTimeStamp>,
    in_input_data: NonNull<AudioBufferList>,
    _in_input_time: NonNull<AudioTimeStamp>,
    _out_output_data: NonNull<AudioBufferList>,
    _in_output_time: NonNull<AudioTimeStamp>,
    in_client_data: *mut c_void,
) -> i32 {
    let id = in_client_data.addr();
    if id == 0 {
        return 0;
    }
    let ctx = {
        let map = tap_registry().read().unwrap_or_else(|e| e.into_inner());
        map.get(&id).cloned()
    };
    let Some(ctx) = ctx else {
        return 0;
    };
    if !ctx.running.load(Ordering::Acquire) {
        return 0;
    }
    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        unsafe { process_tap_buffers(&ctx, in_input_data) };
    }));
    0
}

/// A Core Audio global process tap on macOS 14.2+. Captures all audio output across apps
/// without binding to a specific output device UID (and avoids cpal's duplex-device bug),
/// while excluding virtual audio-router/EQ relay processes (e.g. eqMac, Boom 3D, SoundSource)
/// so their delayed re-emitted stream is never mixed on top of the original app audio.
pub(super) struct GlobalTap {
    tap_id: AudioObjectID,
    aggregate_id: AudioObjectID,
    proc_id: AudioDeviceIOProcID,
    callback_id: usize,
    ctx: Arc<TapCallbackCtx>,
    rate: u32,
    device_started: AtomicBool,
    excluded_routers: Vec<AudioObjectID>,
}

impl GlobalTap {
    pub(super) fn open(
        include_self: bool,
        tx: mpsc::Sender<Chunk>,
        shared: Arc<Shared>,
        started: Arc<OnceLock<Instant>>,
        last_audio_ms: Arc<AtomicU64>,
    ) -> Result<Self> {
        let pid = std::process::id();
        let instance = TAP_COUNTER.fetch_add(1, Ordering::Relaxed);

        let excluded_routers = router_process_objects();
        let mut excluded_ids = excluded_routers.clone();
        if !include_self {
            if let Some(proc_obj) = own_process_object() {
                if !excluded_ids.contains(&proc_obj) {
                    excluded_ids.push(proc_obj);
                }
            }
        }
        let excluded_nums: Vec<objc2::rc::Retained<NSNumber>> = excluded_ids
            .iter()
            .map(|&id| NSNumber::initWithUnsignedInt(NSNumber::alloc(), id))
            .collect();
        let excluded: objc2::rc::Retained<NSArray<NSNumber>> = if excluded_nums.is_empty() {
            NSArray::new()
        } else {
            NSArray::from_retained_slice(&excluded_nums)
        };

        let tap_desc = unsafe { CATapDescription::initStereoGlobalTapButExcludeProcesses(CATapDescription::alloc(), &excluded) };
        unsafe {
            tap_desc.setMuteBehavior(CATapMuteBehavior::Unmuted);
            tap_desc.setPrivate(true);
            tap_desc.setExclusive(true);
            tap_desc.setName(&NSString::from_str(&format!("Polarity Transcribe tap {pid}.{instance}")));
        }

        let mut tap_id_uninit = MaybeUninit::<AudioObjectID>::uninit();
        let tap_id = unsafe {
            let status = AudioHardwareCreateProcessTap(Some(tap_desc.as_ref()), tap_id_uninit.as_mut_ptr());
            if status != kAudioHardwareNoError {
                return Err(os_err(status, "could not create Core Audio process tap"));
            }
            tap_id_uninit.assume_init()
        };

        // Read the tap's actual audio stream format.
        let fmt_addr = AudioObjectPropertyAddress {
            mSelector: kAudioTapPropertyFormat,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain,
        };
        let mut asbd: AudioStreamBasicDescription = unsafe { mem::zeroed() };
        let mut asbd_size = mem::size_of::<AudioStreamBasicDescription>() as u32;
        let fmt_status = unsafe {
            AudioObjectGetPropertyData(
                tap_id,
                NonNull::from(&fmt_addr),
                0,
                ptr::null(),
                NonNull::from(&mut asbd_size),
                NonNull::from(&mut asbd).cast(),
            )
        };
        if fmt_status != kAudioHardwareNoError {
            unsafe {
                let _ = AudioHardwareDestroyProcessTap(tap_id);
            }
            return Err(os_err(fmt_status, "could not read Core Audio tap format"));
        }
        let rate = if asbd.mSampleRate >= 8000.0 { asbd.mSampleRate.round() as u32 } else { 48_000 };
        let is_float = (asbd.mFormatFlags & kAudioFormatFlagIsFloat) != 0;
        let bits_per_channel = asbd.mBitsPerChannel;
        if !((is_float && bits_per_channel == 32) || (!is_float && bits_per_channel == 16)) {
            unsafe {
                let _ = AudioHardwareDestroyProcessTap(tap_id);
            }
            bail!("unsupported Core Audio tap sample format (float={is_float}, bits={bits_per_channel})");
        }

        let tap_uid = unsafe { tap_desc.UUID().UUIDString() };
        let agg_props = make_aggregate_properties(
            &tap_uid,
            &format!("nl.polarity.transcribe.tap-agg.{pid}.{instance}"),
            &format!("Polarity Transcribe Tap {pid}.{instance}"),
        );
        let mut aggregate_id: AudioObjectID = 0;
        let agg_status = unsafe {
            AudioHardwareCreateAggregateDevice(agg_props.as_ref(), NonNull::from(&mut aggregate_id))
        };
        if agg_status != kAudioHardwareNoError {
            unsafe {
                let _ = AudioHardwareDestroyProcessTap(tap_id);
            }
            return Err(os_err(agg_status, "could not create Core Audio aggregate device"));
        }

        let ctx = Arc::new(TapCallbackCtx {
            tx,
            shared,
            started,
            last_audio_ms,
            running: AtomicBool::new(false),
            is_float,
            bits_per_channel,
        });
        let callback_id = next_handle_id(&NEXT_TAP_CALLBACK_ID);
        {
            let mut map = tap_registry().write().unwrap_or_else(|e| e.into_inner());
            map.insert(callback_id, Arc::clone(&ctx));
        }

        let mut proc_id: AudioDeviceIOProcID = None;
        let io_status = unsafe {
            AudioDeviceCreateIOProcID(
                aggregate_id,
                Some(tap_io_proc),
                ptr::without_provenance_mut(callback_id),
                NonNull::from(&mut proc_id),
            )
        };
        if io_status != kAudioHardwareNoError {
            let removed = {
                let mut map = tap_registry().write().unwrap_or_else(|e| e.into_inner());
                map.remove(&callback_id)
            };
            drop(removed);
            unsafe {
                let _ = AudioHardwareDestroyAggregateDevice(aggregate_id);
                let _ = AudioHardwareDestroyProcessTap(tap_id);
            }
            return Err(os_err(io_status, "could not register Core Audio tap IOProc"));
        }

        // Defer `AudioDeviceStart` to `start()` so the microphone always starts before the global
        // process tap (Core Audio can otherwise stall `BuiltInMicrophoneDevice` IO startup).
        Ok(Self {
            tap_id,
            aggregate_id,
            proc_id,
            callback_id,
            ctx,
            rate,
            device_started: AtomicBool::new(false),
            excluded_routers,
        })
    }

    pub(super) fn rate(&self) -> u32 {
        self.rate
    }

    /// Returns true if a new audio-router/EQ relay process appeared after this tap was created
    /// (e.g. eqMac launched or restarted with a new PID mid-recording).
    pub(super) fn has_unexcluded_router_process(&self) -> bool {
        router_process_objects().iter().any(|id| !self.excluded_routers.contains(id))
    }

    pub(super) fn start(&self) -> Result<()> {
        if self.device_started.load(Ordering::Acquire) {
            return Ok(());
        }
        self.ctx.running.store(true, Ordering::Release);
        let start_status = unsafe { AudioDeviceStart(self.aggregate_id, self.proc_id) };
        if start_status != kAudioHardwareNoError {
            self.ctx.running.store(false, Ordering::Release);
            return Err(os_err(start_status, "could not start Core Audio tap"));
        }
        self.device_started.store(true, Ordering::Release);
        Ok(())
    }
}

impl Drop for GlobalTap {
    fn drop(&mut self) {
        self.ctx.running.store(false, Ordering::Release);
        let removed = {
            let mut map = tap_registry().write().unwrap_or_else(|e| e.into_inner());
            map.remove(&self.callback_id)
        };
        drop(removed);
        unsafe {
            if self.device_started.swap(false, Ordering::AcqRel) {
                let _ = AudioDeviceStop(self.aggregate_id, self.proc_id);
            }
            let _ = AudioDeviceDestroyIOProcID(self.aggregate_id, self.proc_id);
            let _ = AudioHardwareDestroyAggregateDevice(self.aggregate_id);
            let _ = AudioHardwareDestroyProcessTap(self.tap_id);
        }
    }
}

struct PropListenerEntry {
    active: AtomicBool,
    callback: Arc<dyn Fn() + Send + Sync>,
}

static NEXT_LISTENER_ID: AtomicUsize = AtomicUsize::new(1);

fn listener_registry() -> &'static RwLock<HashMap<usize, Arc<PropListenerEntry>>> {
    static REGISTRY: OnceLock<RwLock<HashMap<usize, Arc<PropListenerEntry>>>> = OnceLock::new();
    REGISTRY.get_or_init(|| RwLock::new(HashMap::new()))
}

/// Thread-safe Core Audio property listener wrapper.
///
/// Core Audio HAL may invoke property listeners concurrently on internal notification queues and
/// may still have a callback queued or in flight while `AudioObjectRemovePropertyListener` runs.
/// Passing an opaque handle ID (never a dereferenced raw pointer) backed by a shared registry of
/// `Arc<PropListenerEntry>` avoids both `&mut` aliasing UB and drop-time use-after-free.
struct PropListener {
    object_id: AudioObjectID,
    address: AudioObjectPropertyAddress,
    id: usize,
    entry: Arc<PropListenerEntry>,
}

unsafe extern "C-unwind" fn listener_shim(
    _: AudioObjectID,
    _: u32,
    _: NonNull<AudioObjectPropertyAddress>,
    client_data: *mut c_void,
) -> i32 {
    let id = client_data.addr();
    if id == 0 {
        return 0;
    }
    let entry = {
        let map = listener_registry().read().unwrap_or_else(|e| e.into_inner());
        map.get(&id).cloned()
    };
    if let Some(entry) = entry {
        if entry.active.load(Ordering::Acquire) {
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| (entry.callback)()));
        }
    }
    0
}

impl PropListener {
    fn new(object_id: AudioObjectID, selector: u32, callback: Arc<dyn Fn() + Send + Sync>) -> Option<Self> {
        let address = AudioObjectPropertyAddress {
            mSelector: selector,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain,
        };
        let id = next_handle_id(&NEXT_LISTENER_ID);
        let entry = Arc::new(PropListenerEntry {
            active: AtomicBool::new(true),
            callback,
        });
        {
            let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
            map.insert(id, Arc::clone(&entry));
        }
        let status = unsafe {
            AudioObjectAddPropertyListener(
                object_id,
                NonNull::from(&address),
                Some(listener_shim),
                ptr::without_provenance_mut(id),
            )
        };
        if status == kAudioHardwareNoError {
            Some(Self { object_id, address, id, entry })
        } else {
            entry.active.store(false, Ordering::Release);
            let removed = {
                let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
                map.remove(&id)
            };
            drop(removed);
            None
        }
    }
}

impl Drop for PropListener {
    fn drop(&mut self) {
        self.entry.active.store(false, Ordering::Release);
        let removed = {
            let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
            map.remove(&self.id)
        };
        drop(removed);
        unsafe {
            let _ = AudioObjectRemovePropertyListener(
                self.object_id,
                NonNull::from(&self.address),
                Some(listener_shim),
                ptr::without_provenance_mut(self.id),
            );
        }
    }
}

/// Watches default input and output device changes on macOS.
pub(super) struct TopologyWatcher {
    _listeners: Vec<PropListener>,
}

impl TopologyWatcher {
    pub(super) fn new(on_change: impl Fn() + Send + Sync + 'static) -> Option<Self> {
        let cb: Arc<dyn Fn() + Send + Sync> = Arc::new(on_change);
        let mut listeners = Vec::new();
        for selector in [kAudioHardwarePropertyDefaultInputDevice, kAudioHardwarePropertyDefaultOutputDevice] {
            if let Some(l) = PropListener::new(kAudioObjectSystemObject as AudioObjectID, selector, Arc::clone(&cb)) {
                listeners.push(l);
            }
        }
        if listeners.is_empty() { None } else { Some(Self { _listeners: listeners }) }
    }
}

/// Watches a specific Core Audio device for sample-rate changes (Bluetooth A2DP ↔ HFP) or death.
pub(super) struct DeviceWatcher {
    _listeners: Vec<PropListener>,
}

impl DeviceWatcher {
    pub(super) fn new(raw_uid: &str, on_change: impl Fn() + Send + Sync + 'static) -> Option<Self> {
        let dev_id = find_device_by_uid(raw_uid)?;
        let cb: Arc<dyn Fn() + Send + Sync> = Arc::new(on_change);
        let mut listeners = Vec::new();
        for selector in [kAudioDevicePropertyNominalSampleRate, kAudioDevicePropertyDeviceIsAlive] {
            if let Some(l) = PropListener::new(dev_id, selector, Arc::clone(&cb)) {
                listeners.push(l);
            }
        }
        if listeners.is_empty() { None } else { Some(Self { _listeners: listeners }) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plugin_companion_prefix_extracts_specific_driver_apps_only() {
        assert_eq!(plugin_companion_prefix("com.bitgapp.eqmac.driver").as_deref(), Some("com.bitgapp.eqmac"));
        assert_eq!(plugin_companion_prefix("com.rode.rodeConnect.driver").as_deref(), Some("com.rode.rodeconnect"));
        assert_eq!(plugin_companion_prefix("com.globaldelight.Boom3D.hal").as_deref(), Some("com.globaldelight.boom3d"));
        assert_eq!(plugin_companion_prefix("com.bearisdriving.BGM.Driver").as_deref(), Some("com.bearisdriving.bgm"));

        // Apple drivers, 2-segment vendor drivers, and non-suffixed virtual devices must be ignored.
        assert_eq!(plugin_companion_prefix("com.apple.audio.MacAudio"), None);
        assert_eq!(plugin_companion_prefix("com.apple.usbaudiod.driver"), None);
        assert_eq!(plugin_companion_prefix("com.uaudio.driver"), None);
        assert_eq!(plugin_companion_prefix("com.microsoft.MSTeamsAudioDevice"), None);
        assert_eq!(plugin_companion_prefix("us.zoom.ZoomAudioDevice"), None);
    }

    #[test]
    fn audio_router_detection_excludes_routers_but_never_call_or_browser_apps() {
        let dynamic = vec![
            plugin_companion_prefix("com.bitgapp.eqmac.driver").unwrap(),
            plugin_companion_prefix("com.example.customEq.driver").unwrap(),
        ];

        for router in [
            "com.bitgapp.eqmac",
            "com.bitgapp.eqmac.helper",
            "com.globaldelight.Boom3D",
            "com.bearisdriving.BGM.App",
            "com.rogueamoeba.SoundSource",
            "com.rogueamoeba.Loopback",
            "com.sonarworks.SoundID.Reference",
            "com.rode.rodeconnect",
            "com.elgato.WaveLink",
            "ai.krisp.krispMac",
            "com.example.customeq",
            "com.example.customeq.agent",
        ] {
            assert!(is_audio_router_bundle(router, &dynamic), "expected router to be excluded: {router}");
        }

        for normal_app in [
            "",
            "com.apple.Safari",
            "com.apple.FaceTime",
            "com.google.Chrome",
            "org.mozilla.firefox",
            "us.zoom.xos",
            "com.microsoft.teams2",
            "com.microsoft.teams",
            "com.tinyspeck.slackmacgap",
            "com.hnc.Discord",
            "net.whatsapp.WhatsApp",
            "com.cisco.webexmeetingsapp",
            "com.spotify.client",
        ] {
            assert!(!is_audio_router_bundle(normal_app, &dynamic), "must not exclude normal app: {normal_app}");
        }
    }

    #[test]
    fn listener_shim_is_concurrent_and_drop_safe() {
        let addr = AudioObjectPropertyAddress {
            mSelector: kAudioHardwarePropertyDefaultInputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain,
        };
        let hits = Arc::new(AtomicUsize::new(0));
        let hits_cb = Arc::clone(&hits);
        let id = next_handle_id(&NEXT_LISTENER_ID);
        let entry = Arc::new(PropListenerEntry {
            active: AtomicBool::new(true),
            callback: Arc::new(move || {
                hits_cb.fetch_add(1, Ordering::Relaxed);
            }),
        });
        {
            let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
            map.insert(id, Arc::clone(&entry));
        }

        // Fire concurrently from multiple threads with the same handle ID.
        std::thread::scope(|scope| {
            for _ in 0..8 {
                scope.spawn(|| {
                    for _ in 0..250 {
                        let status = unsafe {
                            listener_shim(0, 1, NonNull::from(&addr), ptr::without_provenance_mut(id))
                        };
                        assert_eq!(status, 0);
                    }
                });
            }
        });
        assert_eq!(hits.load(Ordering::Relaxed), 8 * 250);

        // Simulate Drop teardown: deactivate + remove from registry, then deliver late callbacks.
        entry.active.store(false, Ordering::Release);
        {
            let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
            map.remove(&id);
        }
        let late_status = unsafe { listener_shim(0, 1, NonNull::from(&addr), ptr::without_provenance_mut(id)) };
        let null_status = unsafe { listener_shim(0, 1, NonNull::from(&addr), ptr::null_mut()) };
        assert_eq!(late_status, 0);
        assert_eq!(null_status, 0);
        assert_eq!(hits.load(Ordering::Relaxed), 8 * 250);
    }

    #[test]
    fn listener_shim_contains_panics() {
        let addr = AudioObjectPropertyAddress {
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain,
        };
        let id = next_handle_id(&NEXT_LISTENER_ID);
        let entry = Arc::new(PropListenerEntry {
            active: AtomicBool::new(true),
            callback: Arc::new(|| panic!("boom inside listener")),
        });
        {
            let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
            map.insert(id, entry);
        }
        let status = unsafe { listener_shim(0, 1, NonNull::from(&addr), ptr::without_provenance_mut(id)) };
        assert_eq!(status, 0);
        let mut map = listener_registry().write().unwrap_or_else(|e| e.into_inner());
        map.remove(&id);
    }

    #[test]
    fn tap_io_proc_ignores_null_and_stale_handles() {
        let ts: AudioTimeStamp = unsafe { mem::zeroed() };
        let abl: AudioBufferList = unsafe { mem::zeroed() };
        let null_status = unsafe {
            tap_io_proc(
                0,
                NonNull::from(&ts),
                NonNull::from(&abl),
                NonNull::from(&ts),
                NonNull::from(&abl),
                NonNull::from(&ts),
                ptr::null_mut(),
            )
        };
        let stale_status = unsafe {
            tap_io_proc(
                0,
                NonNull::from(&ts),
                NonNull::from(&abl),
                NonNull::from(&ts),
                NonNull::from(&abl),
                NonNull::from(&ts),
                ptr::without_provenance_mut(usize::MAX),
            )
        };
        assert_eq!(null_status, 0);
        assert_eq!(stale_status, 0);
    }
}
