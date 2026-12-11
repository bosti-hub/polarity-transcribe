//! Windows audio helpers: Multi-Role WASAPI Endpoint Loopback (capturing both `eConsole` and
//! `eCommunications` default render endpoints directly so virtual microphone cables like
//! `VB-Audio Virtual Cable` / OBS virtual mic are never leaked into the computer-sound track and
//! virtual audio enhancers are never double-captured), topology change watching across both
//! roles, device transport classification and free disk space checks.

use super::{Chunk, DeviceTransport, Shared, OUTPUT_RATE};
use crate::fsutil::f32_to_i16;
use anyhow::{anyhow, bail, Context, Result};
use cpal::traits::DeviceTrait;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, OnceLock};
use std::thread::{self, JoinHandle};
use std::time::Instant;
use windows::core::{GUID, Interface, PCWSTR};
use windows::Win32::Devices::Properties::{DEVPKEY_Device_EnumeratorName, DEVPKEY_Device_FriendlyName};
use windows::Win32::Foundation::{CloseHandle, HANDLE, PROPERTYKEY, WAIT_OBJECT_0, WAIT_TIMEOUT};
use windows::Win32::Media::Audio::{
    self, AudioSessionStateActive, IAudioCaptureClient, IAudioClient, IAudioSessionControl2,
    IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, IMMNotificationClient,
    IMMNotificationClient_Impl, MMDeviceEnumerator, AUDCLNT_BUFFERFLAGS_SILENT,
    AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, DEVICE_STATE_ACTIVE,
    DEVICE_STATE_DISABLED, DEVICE_STATE_NOTPRESENT, DEVICE_STATE_UNPLUGGED, WAVEFORMATEX,
    WAVEFORMATEXTENSIBLE, WAVE_FORMAT_PCM,
};
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::Win32::System::Com::{
    self, CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Threading::{
    CreateEventW, OpenProcess, QueryFullProcessImageNameW, SetEvent, WaitForMultipleObjects,
    WaitForSingleObject, INFINITE, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::System::Variant::VT_LPWSTR;

const WAVE_FORMAT_IEEE_FLOAT_TAG: u16 = 0x0003;
const WAVE_FORMAT_EXTENSIBLE_TAG: u16 = 0xFFFE;
const KSDATAFORMAT_SUBTYPE_PCM: GUID = GUID::from_u128(0x00000001_0000_0010_8000_00aa00389b71);
const KSDATAFORMAT_SUBTYPE_IEEE_FLOAT: GUID = GUID::from_u128(0x00000003_0000_0010_8000_00aa00389b71);

/// Loopback ring buffer size requested from WASAPI (100 ms in 100-ns units).
const LOOPBACK_BUFFER_HNS: i64 = 1_000_000;
/// Polling cadence while capturing endpoint loopback (milliseconds).
const POLL_MS: u32 = 10;
/// Cushion kept behind `Instant::now()` when padding idle silence so an in-flight WASAPI packet
/// never gets overshot.
const IDLE_CUSHION_SEC: f64 = 0.015;
/// Minimum idle silence fill (10 ms at 48 kHz) per chunk.
const MIN_SILENCE_PAD_FRAMES: u64 = (OUTPUT_RATE / 100) as u64;

fn to_wide(s: &OsStr) -> Vec<u16> {
    s.encode_wide().chain(std::iter::once(0)).collect()
}

/// Free space available to the caller on the volume holding `path`.
pub(super) fn free_disk_bytes(path: &Path) -> Option<u64> {
    let mut cur = Some(path);
    let existing = loop {
        let p = cur?;
        if p.exists() {
            break p;
        }
        cur = p.parent();
    };
    let wide = to_wide(existing.as_os_str());
    let mut available = 0u64;
    unsafe { GetDiskFreeSpaceExW(PCWSTR(wide.as_ptr()), Some(&mut available), None, None).ok()? };
    Some(available)
}

fn is_virtual_enumerator(enum_name: &str) -> bool {
    matches!(enum_name.to_ascii_uppercase().as_str(), "MMDEVAPI" | "SW" | "SWD" | "ROOT")
}

fn transport_from_enumerator(enum_name: &str) -> Option<DeviceTransport> {
    let up = enum_name.to_ascii_uppercase();
    if up.starts_with("BTH") {
        Some(DeviceTransport::Bluetooth)
    } else if matches!(up.as_str(), "HDAUDIO" | "INTELAUDIO" | "SOUNDWIRE" | "ACP" | "ACPI" | "PCI") {
        Some(DeviceTransport::BuiltIn)
    } else if up.starts_with("USB") || up == "HID" {
        Some(DeviceTransport::Usb)
    } else if is_virtual_enumerator(&up) {
        Some(DeviceTransport::Virtual)
    } else {
        None
    }
}

/// Classifies a WASAPI endpoint by its device enumerator, catching Bluetooth Hands-Free
/// (`BTHHFENUM`) and modern Intel Smart Sound built-in microphones (`INTELAUDIO`) that cpal
/// leaves as `Unknown`.
pub(super) fn device_transport(device: &cpal::Device) -> DeviceTransport {
    if let Ok(id) = device.id() {
        if let Some(enum_name) = query_enumerator_by_id(id.id()) {
            if let Some(t) = transport_from_enumerator(&enum_name) {
                return t;
            }
        }
    }
    match device.description().ok().map(|d| d.interface_type()) {
        Some(cpal::InterfaceType::Bluetooth) => DeviceTransport::Bluetooth,
        Some(cpal::InterfaceType::BuiltIn) => DeviceTransport::BuiltIn,
        Some(cpal::InterfaceType::Usb) => DeviceTransport::Usb,
        Some(cpal::InterfaceType::Virtual) => DeviceTransport::Virtual,
        _ => DeviceTransport::Other,
    }
}

fn query_string_property(dev: &IMMDevice, fmtid: GUID, pid: u32) -> Option<String> {
    unsafe {
        let store = dev.OpenPropertyStore(STGM_READ).ok()?;
        let key = PROPERTYKEY { fmtid, pid };
        let prop = store.GetValue(&key).ok()?;
        if prop.Anonymous.Anonymous.vt == VT_LPWSTR {
            let p = prop.Anonymous.Anonymous.Anonymous.pwszVal;
            if !p.is_null() {
                return p.to_string().ok();
            }
        }
        None
    }
}

fn query_enumerator_for_device(dev: &IMMDevice) -> Option<String> {
    query_string_property(dev, DEVPKEY_Device_EnumeratorName.fmtid, DEVPKEY_Device_EnumeratorName.pid)
}

fn query_friendly_name(dev: &IMMDevice) -> Option<String> {
    query_string_property(dev, DEVPKEY_Device_FriendlyName.fmtid, DEVPKEY_Device_FriendlyName.pid)
}

fn query_device_id(dev: &IMMDevice) -> Option<String> {
    unsafe {
        let pwstr = dev.GetId().ok()?;
        let s = pwstr.to_string().ok();
        Com::CoTaskMemFree(Some(pwstr.0 as *const _));
        s
    }
}

fn query_enumerator_by_id(raw_id: &str) -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let wide = to_wide(OsStr::new(raw_id));
        let dev = enumerator.GetDevice(PCWSTR(wide.as_ptr())).ok()?;
        query_enumerator_for_device(&dev)
    }
}

/// Known Windows audio-router / EQ relay executables that read from a virtual playback device
/// and replay processed audio to a physical speaker endpoint.
fn is_known_router_exe(exe_name: &str) -> bool {
    let lower = exe_name.to_ascii_lowercase();
    const PREFIXES: &[&str] = &[
        "fxsound",
        "voicemeeter",
        "steelseriesgg",
        "steelseriessonar",
        "wavelink",
        "boom3d",
        "soundid",
        "sonarworks",
        "krisp",
        "rodeconnect",
        "rodecaster",
    ];
    PREFIXES.iter().any(|p| lower.starts_with(p))
}

fn process_exe_name(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(handle);
        if !ok || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        Path::new(&full).file_name().map(|n| n.to_string_lossy().into_owned())
    }
}

/// Returns true if `dev` currently has an active render session from a known virtual audio router.
/// Used to avoid double-capturing when `eConsole` is a virtual router (e.g. FXSound / VoiceMeeter)
/// that relays into a physical `eCommunications` speaker.
fn has_active_router_session(dev: &IMMDevice) -> bool {
    unsafe {
        let Ok(mgr) = dev.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
            return false;
        };
        let Ok(en) = mgr.GetSessionEnumerator() else {
            return false;
        };
        let Ok(count) = en.GetCount() else {
            return false;
        };
        for i in 0..count {
            let Ok(ctrl) = en.GetSession(i) else { continue };
            let Ok(c2) = ctrl.cast::<IAudioSessionControl2>() else { continue };
            if c2.GetState().ok() != Some(AudioSessionStateActive) {
                continue;
            }
            if let Ok(pid) = c2.GetProcessId() {
                if let Some(exe) = process_exe_name(pid) {
                    if is_known_router_exe(&exe) {
                        return true;
                    }
                }
            }
        }
        false
    }
}

struct TargetEndpoint {
    device: IMMDevice,
    id: String,
    name: String,
}

/// Resolves the render endpoint(s) to loopback on Windows:
/// - When `pinned_raw_id` is `Some`, just that endpoint.
/// - Otherwise `eConsole` plus `eCommunications` when they are distinct active endpoints (e.g.
///   desktop speakers + headset, or Bluetooth Stereo A2DP + Hands-Free AG Audio), skipping
///   `eCommunications` only if a virtual `eConsole` router is actively relaying into it.
fn resolve_target_endpoints(enumerator: &IMMDeviceEnumerator, pinned_raw_id: Option<&str>) -> Result<Vec<TargetEndpoint>> {
    if let Some(raw_id) = pinned_raw_id {
        let wide = to_wide(OsStr::new(raw_id));
        let dev = unsafe { enumerator.GetDevice(PCWSTR(wide.as_ptr())).context("pinned output device not found")? };
        let id = query_device_id(&dev).unwrap_or_else(|| raw_id.to_string());
        let name = query_friendly_name(&dev).unwrap_or_else(|| "System audio".into());
        return Ok(vec![TargetEndpoint { device: dev, id, name }]);
    }

    let mut targets: Vec<TargetEndpoint> = Vec::with_capacity(2);
    let console = unsafe { enumerator.GetDefaultAudioEndpoint(Audio::eRender, Audio::eConsole).ok() };
    let comm = unsafe { enumerator.GetDefaultAudioEndpoint(Audio::eRender, Audio::eCommunications).ok() };

    let console_is_virtual = console
        .as_ref()
        .and_then(query_enumerator_for_device)
        .is_some_and(|e| is_virtual_enumerator(&e));

    if let Some(dev) = console {
        if let Some(id) = query_device_id(&dev) {
            let name = query_friendly_name(&dev).unwrap_or_else(|| "System audio".into());
            targets.push(TargetEndpoint { device: dev, id, name });
        }
    }

    if let Some(dev) = comm {
        if let Some(id) = query_device_id(&dev) {
            let already = targets.iter().any(|t| t.id.eq_ignore_ascii_case(&id));
            if !already {
                let comm_transport = query_enumerator_for_device(&dev)
                    .as_deref()
                    .and_then(transport_from_enumerator)
                    .unwrap_or(DeviceTransport::Other);
                let relayed_from_virtual = console_is_virtual
                    && matches!(comm_transport, DeviceTransport::BuiltIn | DeviceTransport::Other)
                    && has_active_router_session(&dev);
                if !relayed_from_virtual {
                    let name = query_friendly_name(&dev).unwrap_or_else(|| "System audio".into());
                    targets.push(TargetEndpoint { device: dev, id, name });
                }
            }
        }
    }

    if targets.is_empty() {
        bail!("no sound output found");
    }
    Ok(targets)
}

/// Returns a canonical signature of the active Windows default render endpoint(s)
/// (`eConsole`, and `eCommunications` when distinct) so the recorder watchdog detects changes to
/// either role and switches segments cleanly.
pub(super) fn default_output_signature() -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let targets = resolve_target_endpoints(&enumerator, None).ok()?;
        Some(targets.iter().map(|t| t.id.as_str()).collect::<Vec<_>>().join("|"))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SampleKind {
    F32,
    F64,
    I16,
    I24,
    I32,
    U8,
}

#[derive(Debug, Clone, Copy)]
struct MixFormat {
    rate: u32,
    channels: usize,
    kind: SampleKind,
    block_align: usize,
}

unsafe fn parse_mix_format(mix: *const WAVEFORMATEX) -> Result<MixFormat> {
    if mix.is_null() {
        bail!("GetMixFormat returned null");
    }
    let wf = ptr::read_unaligned(mix);
    let rate = wf.nSamplesPerSec;
    let channels = wf.nChannels as usize;
    let bits = wf.wBitsPerSample;
    let block_align = wf.nBlockAlign as usize;
    if rate == 0 || channels == 0 || block_align == 0 {
        bail!("invalid WASAPI mix format ({rate} Hz, {channels} ch, block_align {block_align})");
    }

    let format_tag = wf.wFormatTag;
    let cb_size = wf.cbSize;
    let is_float = match format_tag {
        t if t == WAVE_FORMAT_PCM as u16 => false,
        WAVE_FORMAT_IEEE_FLOAT_TAG => true,
        WAVE_FORMAT_EXTENSIBLE_TAG if cb_size >= 22 => {
            let ext = ptr::read_unaligned(mix as *const WAVEFORMATEXTENSIBLE);
            let sub = ext.SubFormat;
            if sub == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT {
                true
            } else if sub == KSDATAFORMAT_SUBTYPE_PCM {
                false
            } else {
                bail!("unsupported WASAPI extensible audio subformat");
            }
        }
        other => bail!("unsupported WASAPI format tag 0x{other:04x}"),
    };

    let kind = match (is_float, bits) {
        (true, 32) => SampleKind::F32,
        (true, 64) => SampleKind::F64,
        (false, 8) => SampleKind::U8,
        (false, 16) => SampleKind::I16,
        (false, 24) => SampleKind::I24,
        (false, 32) => SampleKind::I32,
        _ => bail!("unsupported WASAPI sample bit depth ({bits}-bit, float={is_float})"),
    };

    Ok(MixFormat { rate, channels, kind, block_align })
}

/// Decodes interleaved WASAPI frames into mono `f32` samples in `[-1.0, 1.0]`.
fn decode_mono(raw: &[u8], frames: usize, fmt: MixFormat, out: &mut Vec<f32>) {
    out.clear();
    out.reserve(frames);
    let needed = frames.saturating_mul(fmt.block_align);
    if raw.len() < needed {
        return;
    }
    let ch = fmt.channels;
    let inv_ch = 1.0 / ch as f32;
    for frame in raw[..needed].chunks_exact(fmt.block_align) {
        let mut sum = 0.0f32;
        match fmt.kind {
            SampleKind::F32 => {
                for c in 0..ch {
                    let b = &frame[c * 4..c * 4 + 4];
                    sum += f32::from_le_bytes([b[0], b[1], b[2], b[3]]);
                }
            }
            SampleKind::F64 => {
                for c in 0..ch {
                    let b = &frame[c * 8..c * 8 + 8];
                    sum += f64::from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]) as f32;
                }
            }
            SampleKind::I16 => {
                for c in 0..ch {
                    let b = &frame[c * 2..c * 2 + 2];
                    sum += i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0;
                }
            }
            SampleKind::I24 => {
                for c in 0..ch {
                    let b = &frame[c * 3..c * 3 + 3];
                    // Sign-extend 24-bit signed little-endian into i32.
                    let s = ((b[0] as i32) | ((b[1] as i32) << 8) | ((b[2] as i32) << 16)) << 8 >> 8;
                    sum += s as f32 / 8_388_608.0;
                }
            }
            SampleKind::I32 => {
                for c in 0..ch {
                    let b = &frame[c * 4..c * 4 + 4];
                    sum += i32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f32 / 2_147_483_648.0;
                }
            }
            SampleKind::U8 => {
                for c in 0..ch {
                    sum += (frame[c] as f32 - 128.0) / 128.0;
                }
            }
        }
        out.push(sum * inv_ch);
    }
}

/// Stateful linear resampler from an endpoint's native sample rate to `OUTPUT_RATE`.
/// Zero-overhead passthrough when `src_rate == dst_rate`.
struct LinearResampler {
    src_rate: u32,
    dst_rate: u32,
    prev: f32,
    has_prev: bool,
    /// Position inside the current input buffer (`-1.0` = `prev`, `0.0` = `input[0]`).
    pos: f64,
}

impl LinearResampler {
    fn new(src_rate: u32, dst_rate: u32) -> Self {
        Self { src_rate: src_rate.max(1), dst_rate: dst_rate.max(1), prev: 0.0, has_prev: false, pos: 0.0 }
    }

    fn push(&mut self, input: &[f32], out: &mut Vec<f32>) {
        if input.is_empty() {
            return;
        }
        if self.src_rate == self.dst_rate {
            out.extend_from_slice(input);
            return;
        }
        if !self.has_prev {
            self.prev = input[0];
            self.has_prev = true;
            self.pos = 0.0;
        }
        let step = self.src_rate as f64 / self.dst_rate as f64;
        let len = input.len() as f64;
        while self.pos < len {
            let sample = if self.pos < 0.0 {
                let frac = (self.pos + 1.0) as f32;
                self.prev + (input[0] - self.prev) * frac
            } else {
                let idx = self.pos.floor() as usize;
                let frac = (self.pos - idx as f64) as f32;
                let a = input[idx];
                let b = if idx + 1 < input.len() { input[idx + 1] } else { a };
                if idx + 1 >= input.len() {
                    // Wait for the next input buffer so interpolation across the boundary is exact.
                    break;
                }
                a + (b - a) * frac
            };
            out.push(sample);
            self.pos += step;
        }
        self.pos -= len;
        self.prev = *input.last().unwrap();
    }
}

/// Mixes one or more endpoint buffers ending at the same wall timestamp (right-aligned).
fn mix_right_aligned(bufs: &[Vec<f32>], out: &mut Vec<f32>) {
    let max_len = bufs.iter().map(|b| b.len()).max().unwrap_or(0);
    out.clear();
    if max_len == 0 {
        return;
    }
    out.resize(max_len, 0.0);
    for buf in bufs {
        if buf.is_empty() {
            continue;
        }
        let offset = max_len - buf.len();
        for (dst, &src) in out[offset..].iter_mut().zip(buf.iter()) {
            *dst += src;
        }
    }
}

struct ActiveEndpoint {
    client: IAudioClient,
    capture: IAudioCaptureClient,
    fmt: MixFormat,
    resampler: LinearResampler,
    mono_scratch: Vec<f32>,
    out_buf: Vec<f32>,
}

impl ActiveEndpoint {
    fn open(target: &TargetEndpoint) -> Result<Self> {
        unsafe {
            let client: IAudioClient = target
                .device
                .Activate(CLSCTX_ALL, None)
                .with_context(|| format!("could not activate audio client for {}", target.name))?;
            let mix = client
                .GetMixFormat()
                .with_context(|| format!("GetMixFormat failed for {}", target.name))?;
            let fmt = parse_mix_format(mix);
            let init_res = fmt.as_ref().ok().map(|_| {
                client.Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK,
                    LOOPBACK_BUFFER_HNS,
                    0,
                    mix,
                    None,
                )
            });
            Com::CoTaskMemFree(Some(mix as *const _));
            let fmt = fmt?;
            init_res
                .unwrap()
                .with_context(|| format!("IAudioClient::Initialize failed for {}", target.name))?;
            let capture: IAudioCaptureClient = client
                .GetService()
                .with_context(|| format!("GetService(IAudioCaptureClient) failed for {}", target.name))?;
            Ok(Self {
                client,
                capture,
                fmt,
                resampler: LinearResampler::new(fmt.rate, OUTPUT_RATE),
                mono_scratch: Vec::new(),
                out_buf: Vec::new(),
            })
        }
    }

    fn drain(&mut self, active_recording: bool) -> Result<()> {
        self.out_buf.clear();
        loop {
            let next = unsafe { self.capture.GetNextPacketSize().context("endpoint loopback read error")? };
            if next == 0 {
                break;
            }
            let mut data_ptr: *mut u8 = ptr::null_mut();
            let mut frames = 0u32;
            let mut flags = 0u32;
            unsafe {
                self.capture
                    .GetBuffer(&mut data_ptr, &mut frames, &mut flags, None, None)
                    .context("endpoint loopback GetBuffer error")?;
            }
            let n = frames as usize;
            if active_recording && n > 0 {
                let silent = (flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32)) != 0 || data_ptr.is_null();
                if silent {
                    self.mono_scratch.clear();
                    self.mono_scratch.resize(n, 0.0);
                } else {
                    let byte_len = n * self.fmt.block_align;
                    let raw = unsafe { std::slice::from_raw_parts(data_ptr as *const u8, byte_len) };
                    decode_mono(raw, n, self.fmt, &mut self.mono_scratch);
                }
                self.resampler.push(&self.mono_scratch, &mut self.out_buf);
            }
            let _ = unsafe { self.capture.ReleaseBuffer(frames) };
        }
        Ok(())
    }
}

/// A handle wrapper so Windows event HANDLEs can move to the worker thread cleanly.
#[derive(Clone, Copy)]
struct SendHandle(HANDLE);
unsafe impl Send for SendHandle {}

/// Captures Windows system audio via direct Multi-Role WASAPI Endpoint Loopback (`eConsole` and,
/// when distinct, `eCommunications`), isolating real playback endpoints from virtual microphone
/// cables (e.g. OBS → VB-Audio Virtual Cable) and preventing virtual-router double capture.
pub(super) struct EndpointLoopback {
    start_event: SendHandle,
    stop_event: SendHandle,
    device_label: String,
    signature: String,
    thread: Option<JoinHandle<()>>,
}

struct OpenedInfo {
    device_label: String,
    signature: String,
}

impl EndpointLoopback {
    pub(super) fn open(
        pinned_raw_id: Option<String>,
        tx: mpsc::Sender<Chunk>,
        shared: Arc<Shared>,
        started: Arc<OnceLock<Instant>>,
        last_audio_ms: Arc<AtomicU64>,
        on_error: Box<dyn FnOnce(String) + Send>,
    ) -> Result<Self> {
        let start_event = SendHandle(unsafe { CreateEventW(None, true, false, None).context("CreateEventW(start)")? });
        let stop_event = SendHandle(unsafe { CreateEventW(None, true, false, None).context("CreateEventW(stop)")? });

        let (ready_tx, ready_rx) = mpsc::channel::<Result<OpenedInfo>>();
        let t_start = start_event;
        let t_stop = stop_event;

        let thread = thread::Builder::new()
            .name("recorder-win-loopback".into())
            .spawn(move || {
                let (t_start, t_stop) = (t_start, t_stop);
                unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                }
                let setup = (|| -> Result<(Vec<ActiveEndpoint>, OpenedInfo)> {
                    let enumerator: IMMDeviceEnumerator =
                        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).context("MMDeviceEnumerator")? };
                    let targets = resolve_target_endpoints(&enumerator, pinned_raw_id.as_deref())?;
                    let mut opened: Vec<ActiveEndpoint> = Vec::with_capacity(targets.len());
                    let mut names: Vec<String> = Vec::with_capacity(targets.len());
                    let mut ids: Vec<String> = Vec::with_capacity(targets.len());
                    let mut first_err: Option<anyhow::Error> = None;
                    for target in &targets {
                        match ActiveEndpoint::open(target) {
                            Ok(ep) => {
                                opened.push(ep);
                                names.push(target.name.clone());
                                ids.push(target.id.clone());
                            }
                            Err(e) => {
                                if first_err.is_none() {
                                    first_err = Some(e);
                                }
                            }
                        }
                    }
                    if opened.is_empty() {
                        return Err(first_err.unwrap_or_else(|| anyhow!("could not open any output loopback")));
                    }
                    let info = OpenedInfo {
                        device_label: names.join(" + "),
                        signature: ids.join("|"),
                    };
                    Ok((opened, info))
                })();

                let mut endpoints = match setup {
                    Ok((eps, info)) => {
                        let _ = ready_tx.send(Ok(info));
                        eps
                    }
                    Err(e) => {
                        let _ = ready_tx.send(Err(e));
                        return;
                    }
                };

                // Wait until `start()` is called (or `drop()` cancels us first).
                let start_wait = [t_stop.0, t_start.0];
                let idx = unsafe { WaitForMultipleObjects(&start_wait, false, INFINITE) };
                if idx == WAIT_OBJECT_0 {
                    return;
                }

                for ep in &endpoints {
                    if let Err(e) = unsafe { ep.client.Start() } {
                        for started_ep in &endpoints {
                            let _ = unsafe { started_ep.client.Stop() };
                        }
                        on_error(format!("endpoint loopback start failed: {e}"));
                        return;
                    }
                }

                let rate = OUTPUT_RATE as f64;
                let mut emitted: u64 = 0;
                let mut clock_offset_sec: f64 = 0.0;
                let mut clock_synced = false;
                let mut mixed: Vec<f32> = Vec::new();
                let mut bufs: Vec<Vec<f32>> = Vec::with_capacity(endpoints.len());
                let mut fatal: Option<String> = None;

                loop {
                    let w = unsafe { WaitForSingleObject(t_stop.0, POLL_MS) };
                    if w == WAIT_OBJECT_0 {
                        break;
                    }
                    if w != WAIT_TIMEOUT {
                        fatal = Some("endpoint loopback wait failed".into());
                        break;
                    }

                    let active_recording = started.get().is_some();
                    bufs.clear();
                    for ep in &mut endpoints {
                        if let Err(e) = ep.drain(active_recording) {
                            fatal = Some(e.to_string());
                            break;
                        }
                        bufs.push(std::mem::take(&mut ep.out_buf));
                    }
                    if fatal.is_some() {
                        break;
                    }
                    let Some(t0) = started.get() else {
                        for (ep, b) in endpoints.iter_mut().zip(bufs.drain(..)) {
                            ep.out_buf = b;
                        }
                        continue;
                    };
                    let wall = t0.elapsed().as_secs_f64();

                    mix_right_aligned(&bufs, &mut mixed);
                    for (ep, b) in endpoints.iter_mut().zip(bufs.drain(..)) {
                        ep.out_buf = b;
                    }

                    if !mixed.is_empty() {
                        let mut samples = Vec::with_capacity(mixed.len());
                        let mut peak = 0f32;
                        for &v in &mixed {
                            let clamped = v.clamp(-1.0, 1.0);
                            peak = peak.max(clamped.abs());
                            samples.push(f32_to_i16(clamped));
                        }
                        emitted += samples.len() as u64;
                        let measured_offset = wall - emitted as f64 / rate;
                        if !clock_synced {
                            clock_offset_sec = measured_offset;
                            clock_synced = true;
                        } else {
                            // Smoothly track hardware crystal offset without jumping on jitter.
                            clock_offset_sec = clock_offset_sec * 0.95 + measured_offset * 0.05;
                        }
                        shared.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
                        shared.frames.fetch_add(samples.len() as u64, Ordering::Relaxed);
                        last_audio_ms.store((wall * 1000.0) as u64, Ordering::Relaxed);
                        let _ = tx.send(Chunk { wall, samples });
                    } else {
                        // All endpoints are idle (no audio playing). Pad digital silence slightly
                        // behind wall time so short pauses between apps or between eConsole and
                        // eCommunications stay aligned to the common clock without stretching.
                        let target = ((wall - clock_offset_sec - IDLE_CUSHION_SEC).max(0.0) * rate).floor() as u64;
                        if target >= emitted + MIN_SILENCE_PAD_FRAMES {
                            let pad = (target - emitted) as usize;
                            emitted = target;
                            let wall_stamp = target as f64 / rate + clock_offset_sec;
                            shared.frames.fetch_add(pad as u64, Ordering::Relaxed);
                            let _ = tx.send(Chunk { wall: wall_stamp, samples: vec![0i16; pad] });
                        }
                    }
                }

                for ep in &endpoints {
                    let _ = unsafe { ep.client.Stop() };
                }
                if let Some(msg) = fatal {
                    on_error(msg);
                }
            })?;

        match ready_rx.recv() {
            Ok(Ok(info)) => Ok(Self {
                start_event,
                stop_event,
                device_label: info.device_label,
                signature: info.signature,
                thread: Some(thread),
            }),
            Ok(Err(e)) => {
                unsafe {
                    let _ = SetEvent(stop_event.0);
                }
                let _ = thread.join();
                unsafe {
                    let _ = CloseHandle(start_event.0);
                    let _ = CloseHandle(stop_event.0);
                }
                Err(e)
            }
            Err(_) => {
                unsafe {
                    let _ = SetEvent(stop_event.0);
                }
                let _ = thread.join();
                unsafe {
                    let _ = CloseHandle(start_event.0);
                    let _ = CloseHandle(stop_event.0);
                }
                bail!("endpoint loopback thread exited unexpectedly")
            }
        }
    }

    pub(super) fn device_label(&self) -> &str {
        &self.device_label
    }

    pub(super) fn signature(&self) -> &str {
        &self.signature
    }

    pub(super) fn start(&self) -> Result<()> {
        unsafe { SetEvent(self.start_event.0).context("could not start endpoint loopback") }
    }
}

impl Drop for EndpointLoopback {
    fn drop(&mut self) {
        unsafe {
            let _ = SetEvent(self.stop_event.0);
        }
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
        unsafe {
            let _ = CloseHandle(self.start_event.0);
            let _ = CloseHandle(self.stop_event.0);
        }
    }
}

/// Watches Windows audio endpoint changes across both `eConsole` and `eCommunications` roles
/// so plugging in or losing Bluetooth earbuds triggers an immediate reconnect.
pub(super) struct TopologyWatcher {
    enumerator: IMMDeviceEnumerator,
    client: IMMNotificationClient,
}

// SAFETY: IMMDeviceEnumerator / IMMNotificationClient registration and unregistration are COM
// thread-safe operations; COM is initialized before unregister in Drop.
unsafe impl Send for TopologyWatcher {}

#[windows::core::implement(IMMNotificationClient)]
struct NotifyCallback(Box<dyn Fn() + Send + Sync>);

impl IMMNotificationClient_Impl for NotifyCallback_Impl {
    fn OnDeviceStateChanged(&self, _id: &PCWSTR, state: Audio::DEVICE_STATE) -> windows::core::Result<()> {
        if state == DEVICE_STATE_ACTIVE
            || state == DEVICE_STATE_DISABLED
            || state == DEVICE_STATE_NOTPRESENT
            || state == DEVICE_STATE_UNPLUGGED
        {
            (self.0)();
        }
        Ok(())
    }

    fn OnDeviceAdded(&self, _id: &PCWSTR) -> windows::core::Result<()> {
        (self.0)();
        Ok(())
    }

    fn OnDeviceRemoved(&self, _id: &PCWSTR) -> windows::core::Result<()> {
        (self.0)();
        Ok(())
    }

    fn OnDefaultDeviceChanged(&self, _flow: Audio::EDataFlow, _role: Audio::ERole, _id: &PCWSTR) -> windows::core::Result<()> {
        // Watch BOTH eConsole and eCommunications (Bluetooth Hands-Free uses eCommunications).
        (self.0)();
        Ok(())
    }

    fn OnPropertyValueChanged(&self, _id: &PCWSTR, _key: &PROPERTYKEY) -> windows::core::Result<()> {
        Ok(())
    }
}

impl TopologyWatcher {
    pub(super) fn new(on_change: impl Fn() + Send + Sync + 'static) -> Option<Self> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let client: IMMNotificationClient = NotifyCallback(Box::new(on_change)).into();
            enumerator.RegisterEndpointNotificationCallback(&client).ok()?;
            Some(Self { enumerator, client })
        }
    }
}

impl Drop for TopologyWatcher {
    fn drop(&mut self) {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let _ = self.enumerator.UnregisterEndpointNotificationCallback(&self.client);
        }
    }
}

/// Returns the default communications render endpoint's raw ID if it exists (used by PerDevice
/// fallback paths if ever needed).
pub(super) fn communications_output_id() -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let comm = enumerator.GetDefaultAudioEndpoint(Audio::eRender, Audio::eCommunications).ok()?;
        query_device_id(&comm)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resampler_preserves_length_and_sine_wave_from_16khz_to_48khz() {
        let mut r = LinearResampler::new(16_000, 48_000);
        let mut out = Vec::new();
        let freq = 440.0f32;
        // Feed in realistic 10 ms (160-sample) chunks for 0.5 s.
        for chunk_idx in 0..50 {
            let chunk: Vec<f32> = (0..160)
                .map(|i| {
                    let t = (chunk_idx * 160 + i) as f32 / 16_000.0;
                    (2.0 * std::f32::consts::PI * freq * t).sin() * 0.5
                })
                .collect();
            r.push(&chunk, &mut out);
        }
        // Expect ~24,000 samples (within a few boundary samples).
        assert!((out.len() as isize - 24_000).abs() <= 6, "got {} samples", out.len());
        let peak = out.iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!((peak - 0.5).abs() < 0.02, "peak {peak}");
    }

    #[test]
    fn resampler_passthrough_at_48khz_is_exact() {
        let mut r = LinearResampler::new(48_000, 48_000);
        let input = vec![0.1, -0.2, 0.3, -0.4];
        let mut out = Vec::new();
        r.push(&input, &mut out);
        assert_eq!(out, input);
    }

    #[test]
    fn decode_mono_handles_stereo_f32_and_i16_and_i24() {
        let mut out = Vec::new();
        // Stereo f32: [0.5, -0.1] -> avg 0.2
        let mut raw_f32 = Vec::new();
        raw_f32.extend_from_slice(&0.5f32.to_le_bytes());
        raw_f32.extend_from_slice(&(-0.1f32).to_le_bytes());
        let fmt_f32 = MixFormat { rate: 48_000, channels: 2, kind: SampleKind::F32, block_align: 8 };
        decode_mono(&raw_f32, 1, fmt_f32, &mut out);
        assert_eq!(out.len(), 1);
        assert!((out[0] - 0.2).abs() < 1e-6);

        // Stereo i16: [16384 (0.5), 0 (0.0)] -> avg 0.25
        let mut raw_i16 = Vec::new();
        raw_i16.extend_from_slice(&16384i16.to_le_bytes());
        raw_i16.extend_from_slice(&0i16.to_le_bytes());
        let fmt_i16 = MixFormat { rate: 48_000, channels: 2, kind: SampleKind::I16, block_align: 4 };
        decode_mono(&raw_i16, 1, fmt_i16, &mut out);
        assert_eq!(out.len(), 1);
        assert!((out[0] - 0.25).abs() < 1e-4);

        // Mono i24: -4194304 (-0.5 in 24-bit signed = 0xC00000)
        let raw_i24 = [0x00u8, 0x00, 0xC0];
        let fmt_i24 = MixFormat { rate: 48_000, channels: 1, kind: SampleKind::I24, block_align: 3 };
        decode_mono(&raw_i24, 1, fmt_i24, &mut out);
        assert_eq!(out.len(), 1);
        assert!((out[0] - (-0.5)).abs() < 1e-6);
    }

    #[test]
    fn mix_right_aligned_sums_distinct_lengths_at_tail() {
        let mut out = Vec::new();
        let a = vec![0.1, 0.2, 0.3, 0.4];
        let b = vec![0.5, 0.5];
        mix_right_aligned(&[a, b], &mut out);
        assert_eq!(out.len(), 4);
        assert!((out[0] - 0.1).abs() < 1e-6);
        assert!((out[1] - 0.2).abs() < 1e-6);
        assert!((out[2] - 0.8).abs() < 1e-6);
        assert!((out[3] - 0.9).abs() < 1e-6);
    }

    #[test]
    fn router_exe_detection_matches_known_windows_routers() {
        assert!(is_known_router_exe("FxSound.exe"));
        assert!(is_known_router_exe("voicemeeter8x64.exe"));
        assert!(is_known_router_exe("WaveLink.exe"));
        assert!(!is_known_router_exe("firefox.exe"));
        assert!(!is_known_router_exe("ms-teams.exe"));
    }
}
