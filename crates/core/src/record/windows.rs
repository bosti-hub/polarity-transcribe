//! Windows audio helpers: WASAPI Process Loopback (Windows 11 / build 20348+, capturing all
//! applications regardless of which output device they play through), topology change watching
//! (covering both `eConsole` and `eCommunications` roles), device transport classification and
//! free disk space checks.

use super::{Chunk, DeviceTransport, Shared, OUTPUT_RATE};
use anyhow::{anyhow, bail, Context, Result};
use cpal::traits::DeviceTrait;
use std::ffi::OsStr;
use std::mem::{size_of, ManuallyDrop};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, OnceLock};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use windows::core::{Interface, IUnknown, PCWSTR};
use windows::Win32::Devices::Properties::DEVPKEY_Device_EnumeratorName;
use windows::Win32::Foundation::{CloseHandle, HANDLE, PROPERTYKEY, WAIT_OBJECT_0};
use windows::Win32::Media::Audio::{
    self, ActivateAudioInterfaceAsync, IActivateAudioInterfaceAsyncOperation,
    IActivateAudioInterfaceCompletionHandler, IActivateAudioInterfaceCompletionHandler_Impl,
    IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, IMMNotificationClient,
    IMMNotificationClient_Impl, MMDeviceEnumerator, AUDCLNT_BUFFERFLAGS_SILENT,
    AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_EVENTCALLBACK, AUDCLNT_STREAMFLAGS_LOOPBACK,
    AUDIOCLIENT_ACTIVATION_PARAMS, AUDIOCLIENT_ACTIVATION_PARAMS_0,
    AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK, AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS,
    DEVICE_STATE_ACTIVE, DEVICE_STATE_DISABLED, DEVICE_STATE_NOTPRESENT, DEVICE_STATE_UNPLUGGED,
    PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE,
    PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE, VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
    WAVEFORMATEX, WAVE_FORMAT_PCM,
};
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::Win32::System::Com::{
    self, CoCreateInstance, CoInitializeEx, IAgileObject, IAgileObject_Impl, BLOB, CLSCTX_ALL,
    COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Com::StructuredStorage::{
    PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
};
use windows::Win32::System::Threading::{
    CreateEventW, SetEvent, WaitForMultipleObjects, INFINITE,
};
use windows::Win32::System::Variant::{VT_BLOB, VT_LPWSTR};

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

/// Classifies a WASAPI endpoint by its device enumerator, catching Bluetooth Hands-Free
/// (`BTHHFENUM`) and modern Intel Smart Sound built-in microphones (`INTELAUDIO`) that cpal
/// leaves as `Unknown`.
pub(super) fn device_transport(device: &cpal::Device) -> DeviceTransport {
    if let Ok(id) = device.id() {
        if let Some(enum_name) = query_enumerator(id.id()) {
            let up = enum_name.to_ascii_uppercase();
            if up.starts_with("BTH") {
                return DeviceTransport::Bluetooth;
            }
            if matches!(up.as_str(), "HDAUDIO" | "INTELAUDIO" | "SOUNDWIRE" | "ACP" | "ACPI" | "PCI") {
                return DeviceTransport::BuiltIn;
            }
            if up.starts_with("USB") || up == "HID" {
                return DeviceTransport::Usb;
            }
            if matches!(up.as_str(), "MMDEVAPI" | "SW" | "SWD" | "ROOT") {
                return DeviceTransport::Virtual;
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

fn query_enumerator(raw_id: &str) -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let wide = to_wide(OsStr::new(raw_id));
        let dev = enumerator.GetDevice(PCWSTR(wide.as_ptr())).ok()?;
        let store = dev.OpenPropertyStore(STGM_READ).ok()?;
        let key = PROPERTYKEY {
            fmtid: DEVPKEY_Device_EnumeratorName.fmtid,
            pid: DEVPKEY_Device_EnumeratorName.pid,
        };
        let prop = store.GetValue(&key).ok()?;
        if prop.Anonymous.Anonymous.vt == VT_LPWSTR {
            let ptr = prop.Anonymous.Anonymous.Anonymous.pwszVal;
            if !ptr.is_null() {
                return ptr.to_string().ok();
            }
        }
        None
    }
}

/// Checks once whether WASAPI Process Loopback (`VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK`,
/// Windows 11 / build 20348+) activates cleanly on this machine.
pub(super) fn process_loopback_available() -> bool {
    static AVAILABLE: OnceLock<bool> = OnceLock::new();
    *AVAILABLE.get_or_init(|| {
        // Probe on a fresh MTA worker thread so we never clash with the caller's COM apartment.
        thread::spawn(|| {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            activate_process_loopback(false).is_ok()
        })
        .join()
        .unwrap_or(false)
    })
}

/// Agile completion handler required by `ActivateAudioInterfaceAsync` for process loopback.
#[windows::core::implement(IActivateAudioInterfaceCompletionHandler, IAgileObject)]
struct ActivationHandler(mpsc::Sender<windows::core::Result<IUnknown>>);

impl IAgileObject_Impl for ActivationHandler_Impl {}

impl IActivateAudioInterfaceCompletionHandler_Impl for ActivationHandler_Impl {
    fn ActivateCompleted(&self, operation: windows::core::Ref<'_, IActivateAudioInterfaceAsyncOperation>) -> windows::core::Result<()> {
        let res = (|| -> windows::core::Result<IUnknown> {
            let op = operation.ok()?;
            let mut hr = windows::core::HRESULT::default();
            let mut unk: Option<IUnknown> = None;
            unsafe { op.GetActivateResult(&mut hr, &mut unk)? };
            hr.ok()?;
            unk.ok_or_else(|| windows::core::Error::from(windows::Win32::Foundation::E_FAIL))
        })();
        let _ = self.0.send(res);
        Ok(())
    }
}

fn activate_process_loopback(include_self: bool) -> Result<IAudioClient> {
    let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
        ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
        Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
            ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                TargetProcessId: std::process::id(),
                ProcessLoopbackMode: if include_self {
                    PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE
                } else {
                    PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE
                },
            },
        },
    };
    // Stack-backed BLOB: wrap in ManuallyDrop so PropVariantClear never tries to CoTaskMemFree it.
    let prop = ManuallyDrop::new(PROPVARIANT {
        Anonymous: PROPVARIANT_0 {
            Anonymous: ManuallyDrop::new(PROPVARIANT_0_0 {
                vt: VT_BLOB,
                wReserved1: 0,
                wReserved2: 0,
                wReserved3: 0,
                Anonymous: PROPVARIANT_0_0_0 {
                    blob: BLOB {
                        cbSize: size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32,
                        pBlobData: (&mut params as *mut AUDIOCLIENT_ACTIVATION_PARAMS).cast::<u8>(),
                    },
                },
            }),
        },
    });
    let (tx, rx) = mpsc::channel();
    let handler: IActivateAudioInterfaceCompletionHandler = ActivationHandler(tx).into();
    let _op = unsafe {
        ActivateAudioInterfaceAsync(
            VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
            &IAudioClient::IID,
            Some(&*prop),
            &handler,
        )
        .context("ActivateAudioInterfaceAsync failed for process loopback")?
    };
    let unk = rx
        .recv_timeout(Duration::from_secs(5))
        .map_err(|_| anyhow!("timed out activating process loopback"))?
        .context("process loopback activation failed")?;
    let client: IAudioClient = unk.cast().context("activated interface is not IAudioClient")?;
    Ok(client)
}

/// A handle wrapper so Windows event HANDLEs can move to the worker thread cleanly.
#[derive(Clone, Copy)]
struct SendHandle(HANDLE);
unsafe impl Send for SendHandle {}

/// Captures all applications' render audio on Windows 11 via WASAPI Process Loopback.
pub(super) struct ProcessLoopback {
    start_event: SendHandle,
    stop_event: SendHandle,
    thread: Option<JoinHandle<()>>,
}

impl ProcessLoopback {
    pub(super) fn open(
        include_self: bool,
        tx: mpsc::Sender<Chunk>,
        shared: Arc<Shared>,
        started: Arc<OnceLock<Instant>>,
        last_audio_ms: Arc<AtomicU64>,
        on_error: Box<dyn FnOnce(String) + Send>,
    ) -> Result<Self> {
        let start_event = SendHandle(unsafe { CreateEventW(None, true, false, None).context("CreateEventW(start)")? });
        let stop_event = SendHandle(unsafe { CreateEventW(None, true, false, None).context("CreateEventW(stop)")? });

        let (ready_tx, ready_rx) = mpsc::channel::<Result<()>>();
        let t_start = start_event;
        let t_stop = stop_event;

        let thread = thread::Builder::new()
            .name("recorder-win-loopback".into())
            .spawn(move || {
                let (t_start, t_stop) = (t_start, t_stop);
                unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                }
                let setup = (|| -> Result<(IAudioClient, IAudioCaptureClient, SendHandle)> {
                    let client = activate_process_loopback(include_self)?;
                    let wf = WAVEFORMATEX {
                        wFormatTag: WAVE_FORMAT_PCM as u16,
                        nChannels: 2,
                        nSamplesPerSec: OUTPUT_RATE,
                        nAvgBytesPerSec: OUTPUT_RATE * 4,
                        nBlockAlign: 4,
                        wBitsPerSample: 16,
                        cbSize: 0,
                    };
                    unsafe {
                        client
                            .Initialize(
                                AUDCLNT_SHAREMODE_SHARED,
                                AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_EVENTCALLBACK,
                                0,
                                0,
                                &wf,
                                None,
                            )
                            .context("IAudioClient::Initialize failed for process loopback")?;
                    }
                    let sample_event = SendHandle(unsafe { CreateEventW(None, false, false, None).context("CreateEventW(sample)")? });
                    unsafe {
                        client.SetEventHandle(sample_event.0).context("SetEventHandle failed")?;
                    }
                    let capture: IAudioCaptureClient = unsafe { client.GetService().context("GetService(IAudioCaptureClient)")? };
                    Ok((client, capture, sample_event))
                })();

                let (client, capture, sample_event) = match setup {
                    Ok(v) => {
                        let _ = ready_tx.send(Ok(()));
                        v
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
                    unsafe {
                        let _ = CloseHandle(sample_event.0);
                    }
                    return;
                }

                if let Err(e) = unsafe { client.Start() } {
                    unsafe {
                        let _ = CloseHandle(sample_event.0);
                    }
                    on_error(format!("process loopback start failed: {e}"));
                    return;
                }

                let wait_handles = [t_stop.0, sample_event.0];
                let mut fatal: Option<String> = None;

                loop {
                    let w = unsafe { WaitForMultipleObjects(&wait_handles, false, INFINITE) };
                    if w == WAIT_OBJECT_0 {
                        break;
                    }
                    if w.0 != WAIT_OBJECT_0.0 + 1 {
                        fatal = Some("process loopback wait failed".into());
                        break;
                    }

                    loop {
                        let next = match unsafe { capture.GetNextPacketSize() } {
                            Ok(n) => n,
                            Err(e) => {
                                fatal = Some(format!("process loopback read error: {e}"));
                                break;
                            }
                        };
                        if next == 0 {
                            break;
                        }
                        let mut data_ptr: *mut u8 = ptr::null_mut();
                        let mut frames = 0u32;
                        let mut flags = 0u32;
                        if let Err(e) = unsafe { capture.GetBuffer(&mut data_ptr, &mut frames, &mut flags, None, None) } {
                            fatal = Some(format!("process loopback GetBuffer error: {e}"));
                            break;
                        }
                        let wall_opt = started.get().map(|t| t.elapsed().as_secs_f64());
                        let n = frames as usize;
                        let mut samples = Vec::new();
                        let mut peak = 0f32;
                        if wall_opt.is_some() && n > 0 {
                            samples.reserve(n);
                            let silent = (flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32)) != 0 || data_ptr.is_null();
                            if silent {
                                samples.resize(n, 0i16);
                            } else {
                                let raw = unsafe { std::slice::from_raw_parts(data_ptr as *const i16, n * 2) };
                                for pair in raw.chunks_exact(2) {
                                    let avg = ((pair[0] as i32 + pair[1] as i32) / 2) as i16;
                                    let v = (avg as f32 / 32768.0).abs();
                                    peak = peak.max(v);
                                    samples.push(avg);
                                }
                            }
                        }
                        let _ = unsafe { capture.ReleaseBuffer(frames) };
                        if let Some(wall) = wall_opt {
                            if !samples.is_empty() {
                                shared.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
                                shared.frames.fetch_add(samples.len() as u64, Ordering::Relaxed);
                                last_audio_ms.store((wall * 1000.0) as u64, Ordering::Relaxed);
                                let _ = tx.send(Chunk { wall, samples });
                            }
                        }
                    }
                    if fatal.is_some() {
                        break;
                    }
                }

                unsafe {
                    let _ = client.Stop();
                    let _ = CloseHandle(sample_event.0);
                }
                if let Some(msg) = fatal {
                    on_error(msg);
                }
            })?;

        match ready_rx.recv() {
            Ok(Ok(())) => Ok(Self { start_event, stop_event, thread: Some(thread) }),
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
                bail!("process loopback thread exited unexpectedly")
            }
        }
    }

    pub(super) fn start(&self) -> Result<()> {
        unsafe { SetEvent(self.start_event.0).context("could not start process loopback") }
    }
}

impl Drop for ProcessLoopback {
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

/// Returns the default communications render endpoint's raw ID if it exists and differs from
/// `eConsole` (e.g. a Bluetooth Hands-Free AG Audio endpoint used by Teams/Zoom on Windows 10).
pub(super) fn communications_output_id() -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let comm = enumerator.GetDefaultAudioEndpoint(Audio::eRender, Audio::eCommunications).ok()?;
        let pwstr = comm.GetId().ok()?;
        let s = pwstr.to_string().ok();
        Com::CoTaskMemFree(Some(pwstr.0 as *const _));
        s
    }
}
