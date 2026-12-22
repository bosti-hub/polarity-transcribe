//! Recording an interview (online via Teams/Zoom/Meet or in the same room) on this computer.
//!
//! For online calls, the microphone and the computer's sound output are recorded as two separate
//! tracks: the person at this computer on one, everyone on the call on the other. For in-person
//! interviews, only the microphone track is recorded and speaker diarisation separates the voices.
//!
//! While recording, each track writes raw 16-bit mono PCM segments (`<stem>.pcm`) alongside
//! per-buffer wall-clock arrival times (`<stem>.times`), flushed every second. Nothing waits in
//! memory, so a recording cut short by a crash is recovered at the next start.
//!
//! Resilience against mid-call device changes (plugging in Bluetooth earbuds, a dead headset
//! battery, Bluetooth switching between 48 kHz A2DP and 16 kHz HFP):
//! - Tracks are segment-based (`microphone_001`, `microphone_002`, …). Each segment carries its
//!   own sample rate and shares the same monotonic start clock, so switching devices or sample
//!   rates mid-call opens a fresh segment and updates `recording.json` atomically without losing
//!   what came before.
//! - System audio uses a Core Audio Global Process Tap on macOS 14.6+ (bypassing cpal's
//!   duplex-device bug and capturing all apps regardless of output device) and WASAPI Process
//!   Loopback on Windows 11 (capturing all apps across both `eConsole` and `eCommunications`
//!   endpoints), with automatic fallback to endpoint loopback on Windows 10.
//! - [`render`] lines up every segment of every track onto one 48 kHz timeline, correcting clock
//!   drift and reinserting silences where Windows loopback delivered no packets.

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use crate::fsutil::{f32_to_i16, now_ms, read_json, write_json};
use anyhow::{bail, Context, Result};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, SizedSample};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// Sample rate of the finished recording.
pub const OUTPUT_RATE: u32 = 48_000;

/// A track of a recording, in the order of the finished file: left is the person at this
/// computer (or everyone in the room), right is everyone on the online call.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Track {
    Microphone,
    System,
}

impl Track {
    fn stem(self) -> &'static str {
        match self {
            Track::Microphone => "microphone",
            Track::System => "system",
        }
    }

    fn segment_stem(self, index: u32) -> String {
        format!("{}_{index:03}", self.stem())
    }
}

/// Physical transport of an audio device (used to spot Bluetooth headsets that drop to phone
/// quality when their microphone is opened, and to prefer built-in microphones).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum DeviceTransport {
    BuiltIn,
    Bluetooth,
    Usb,
    Virtual,
    #[default]
    Other,
}

/// One contiguous segment of a track, recorded from a single device at a single sample rate.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SegmentMeta {
    /// File stem inside the recording folder (`<stem>.pcm` and `<stem>.times`).
    pub stem: String,
    /// Device name, for the record.
    pub device: String,
    /// Sample rate of `<stem>.pcm`.
    pub rate: u32,
}

/// What the recording folder says about itself (`recording.json`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Meta {
    /// Wall-clock time the recording started (ms since the epoch).
    pub started_ms: u64,
    pub tracks: Vec<TrackMeta>,
    /// Set once the recording was stopped on purpose; a folder without it was cut short.
    #[serde(default)]
    pub stopped: bool,
    /// Whatever the app needs to turn the recording into an interview (name, language, study),
    /// also when it is recovered after a crash.
    #[serde(default)]
    pub context: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackMeta {
    pub track: Track,
    /// Device name of the first segment (kept for backward compatibility with older metadata).
    pub device: String,
    /// Sample rate of the first segment (kept for backward compatibility with older metadata).
    pub rate: u32,
    /// Segments in chronological order. Empty in recordings made before segment support
    /// (which store a single pair `<track>.pcm` / `<track>.times` using `device` and `rate`).
    #[serde(default)]
    pub segments: Vec<SegmentMeta>,
}

impl TrackMeta {
    /// Effective segment list, falling back to the legacy single-file layout when `segments` is empty.
    fn effective_segments(&self) -> Vec<SegmentMeta> {
        if self.segments.is_empty() {
            vec![SegmentMeta { stem: self.track.stem().to_string(), device: self.device.clone(), rate: self.rate }]
        } else {
            self.segments.clone()
        }
    }
}

const META: &str = "recording.json";

pub fn read_meta(dir: &Path) -> Result<Meta> {
    read_json(&dir.join(META))
}

// ---------------------------------------------------------------------------------------------
// Disk space
// ---------------------------------------------------------------------------------------------

/// Free space (in bytes) available on the volume holding `path`, or `None` if it cannot be queried.
pub fn free_disk_bytes(path: &Path) -> Option<u64> {
    #[cfg(windows)]
    {
        windows::free_disk_bytes(path)
    }
    #[cfg(unix)]
    {
        use std::ffi::CString;
        use std::os::unix::ffi::OsStrExt;
        let mut cur = Some(path);
        let existing = loop {
            let p = cur?;
            if p.exists() {
                break p;
            }
            cur = p.parent();
        };
        let cstr = CString::new(existing.as_os_str().as_bytes()).ok()?;
        let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
        if unsafe { libc::statvfs(cstr.as_ptr(), &mut stat) } == 0 {
            Some((stat.f_bavail as u64).saturating_mul(stat.f_frsize as u64))
        } else {
            None
        }
    }
    #[cfg(not(any(windows, unix)))]
    {
        let _ = path;
        None
    }
}

// ---------------------------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub transport: DeviceTransport,
}

/// Whether the computer's sound can be recorded here.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SystemAudio {
    Available,
    /// macOS before 14.6 has no way to record the computer's sound without extra software.
    NeedsNewerMacos,
    Unavailable,
}

/// How system audio is captured on this machine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SystemAudioMode {
    /// Captures system audio automatically without needing an output picker (macOS 14.6+ Global
    /// Process Tap, Windows Multi-Role WASAPI Endpoint Loopback across `eConsole` and
    /// `eCommunications`).
    Global,
    /// Captures a single output endpoint; follows default device switches.
    PerDevice,
    Unavailable,
}

pub fn system_audio() -> SystemAudio {
    #[cfg(target_os = "macos")]
    {
        // The Core Audio tap functions are linked weakly (see build.rs), so on older systems
        // they are missing and must not be called.
        match macos_version() {
            Some(v) if v >= (14, 6) => SystemAudio::Available,
            _ => SystemAudio::NeedsNewerMacos,
        }
    }
    #[cfg(windows)]
    {
        SystemAudio::Available
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        SystemAudio::Unavailable
    }
}

pub fn system_audio_mode() -> SystemAudioMode {
    if system_audio() != SystemAudio::Available {
        return SystemAudioMode::Unavailable;
    }
    #[cfg(target_os = "macos")]
    {
        SystemAudioMode::Global
    }
    #[cfg(windows)]
    {
        SystemAudioMode::Global
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        SystemAudioMode::Unavailable
    }
}

/// Asked once: the Record screen lists the devices every few seconds (to see a headset that was
/// plugged in), and the system's version does not change while the app runs.
#[cfg(target_os = "macos")]
fn macos_version() -> Option<(u32, u32)> {
    static VERSION: std::sync::OnceLock<Option<(u32, u32)>> = std::sync::OnceLock::new();
    *VERSION.get_or_init(|| {
        let out = std::process::Command::new("/usr/bin/sw_vers").arg("-productVersion").output().ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let mut parts = text.trim().split('.').map(|p| p.parse::<u32>().ok());
        Some((parts.next()??, parts.next().flatten().unwrap_or(0)))
    })
}

fn device_transport(device: &cpal::Device) -> DeviceTransport {
    #[cfg(windows)]
    {
        windows::device_transport(device)
    }
    #[cfg(target_os = "macos")]
    {
        macos::device_transport(device)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        match device.description().ok().map(|d| d.interface_type()) {
            Some(cpal::InterfaceType::Bluetooth) => DeviceTransport::Bluetooth,
            Some(cpal::InterfaceType::BuiltIn) => DeviceTransport::BuiltIn,
            Some(cpal::InterfaceType::Usb) => DeviceTransport::Usb,
            Some(cpal::InterfaceType::Virtual) => DeviceTransport::Virtual,
            _ => DeviceTransport::Other,
        }
    }
}

fn describe(device: &cpal::Device) -> Option<(String, String)> {
    let id = device.id().ok()?.to_string();
    let name = device.description().ok().map(|d| d.name().to_string()).unwrap_or_else(|| id.clone());
    Some((id, name))
}

fn list(devices: impl Iterator<Item = cpal::Device>, default: Option<cpal::Device>) -> Vec<Device> {
    let default_id = default.as_ref().and_then(describe).map(|(id, _)| id);
    let mut out: Vec<Device> = devices
        .filter_map(|d| {
            let (id, name) = describe(&d)?;
            let transport = device_transport(&d);
            Some(Device { is_default: default_id.as_deref() == Some(id.as_str()), id, name, transport })
        })
        .collect();
    out.sort_by_key(|d| !d.is_default);
    out
}

/// Microphones, the system's default first.
pub fn microphones() -> Vec<Device> {
    let host = cpal::default_host();
    match host.input_devices() {
        Ok(devices) => list(devices, host.default_input_device()),
        Err(_) => Vec::new(),
    }
}

/// Speakers and headphones whose sound can be recorded, the system's default first.
pub fn outputs() -> Vec<Device> {
    let host = cpal::default_host();
    match host.output_devices() {
        Ok(devices) => list(devices, host.default_output_device()),
        Err(_) => Vec::new(),
    }
}

fn find(devices: impl Iterator<Item = cpal::Device>, id: &str) -> Option<cpal::Device> {
    devices.into_iter().find(|d| d.id().is_ok_and(|i| i.to_string() == id))
}

fn output_device(host: &cpal::Host, id: Option<&str>) -> Result<cpal::Device> {
    match id {
        Some(id) => host.output_devices().ok().and_then(|d| find(d, id)),
        None => None,
    }
    .or_else(|| host.default_output_device())
    .context("no sound output found")
}

// ---------------------------------------------------------------------------------------------
// The test chime
// ---------------------------------------------------------------------------------------------

/// Plays a soft two-note chime for `seconds` on an output device (`None` = the system's
/// default) and returns when it is done.
pub fn play_chime(output: Option<&str>, seconds: f32) -> Result<()> {
    let host = cpal::default_host();
    let device = output_device(&host, output)?;
    let config = device.default_output_config()?;
    let rate = config.sample_rate() as f32;
    let channels = config.channels().max(1) as usize;
    let format = config.sample_format();
    let config: cpal::StreamConfig = config.into();
    let on_error = |_: cpal::Error| {};
    let stream = match format {
        cpal::SampleFormat::F32 => device.build_output_stream(config, chime::<f32>(rate, channels), on_error, None),
        cpal::SampleFormat::I16 => device.build_output_stream(config, chime::<i16>(rate, channels), on_error, None),
        cpal::SampleFormat::I32 => device.build_output_stream(config, chime::<i32>(rate, channels), on_error, None),
        cpal::SampleFormat::U16 => device.build_output_stream(config, chime::<u16>(rate, channels), on_error, None),
        cpal::SampleFormat::F64 => device.build_output_stream(config, chime::<f64>(rate, channels), on_error, None),
        other => bail!("unsupported sample format {other}"),
    }
    .context("could not play the test sound")?;
    stream.play().context("could not play the test sound")?;
    std::thread::sleep(Duration::from_secs_f32(seconds.max(0.0)));
    Ok(())
}

fn chime<T>(rate: f32, channels: usize) -> impl FnMut(&mut [T], &cpal::OutputCallbackInfo) + Send + 'static
where
    T: SizedSample + FromSample<f32>,
{
    let mut n = 0u64;
    move |data: &mut [T], _| {
        for frame in data.chunks_exact_mut(channels) {
            let v = T::from_sample_(chime_sample(n as f32 / rate));
            n += 1;
            frame.fill(v);
        }
    }
}

/// The chime at `t` seconds: a note every half second, 0.4 s long, C5 and E5 in turn, with
/// 10 ms fades so the notes do not click.
fn chime_sample(t: f32) -> f32 {
    let note = (t / 0.5).floor();
    let into = t - note * 0.5;
    if into >= 0.4 {
        return 0.0;
    }
    let freq = if note as u32 % 2 == 1 { 659.25 } else { 523.25 };
    let fade = (into / 0.01).min((0.4 - into) / 0.01).min(1.0);
    0.15 * fade * (std::f32::consts::TAU * freq * t).sin()
}

// ---------------------------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Default)]
pub struct Options {
    /// Microphone id; `None` = follow the system's default (hot-swaps automatically).
    pub microphone: Option<String>,
    /// Also record the computer's sound.
    pub system: bool,
    /// Output device whose sound to record (only used in `PerDevice` fallback mode; `None` = default).
    pub output: Option<String>,
    /// Include our own process in global system-audio capture (used only by the recording test so
    /// it hears `play_chime`; normal recordings exclude Polarity Transcribe itself).
    pub include_self: bool,
    pub context: serde_json::Value,
}

/// Why a track switched to a new audio stream/device while recording.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SwitchReason {
    /// System default device changed (e.g. earbuds plugged in or taken off) while following default.
    DefaultChanged,
    /// Chosen device disconnected; automatically fell back to the system default.
    Fallback,
    /// Stream stalled or sample rate changed (e.g. Bluetooth A2DP ↔ HFP) and was reopened.
    Reconnected,
    /// Researcher switched microphone manually on the Record screen.
    Manual,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackSwitch {
    pub seq: u64,
    pub reason: SwitchReason,
    pub device: String,
}

struct LiveInfo {
    device_id: String,
    device: String,
    default_at_start: Option<String>,
    transport: DeviceTransport,
    rate: u32,
    problem: Option<String>,
    switched: Option<TrackSwitch>,
    switch_seq: u64,
}

/// State one track shares between its audio callback, its writer and the app.
pub(super) struct Shared {
    track: Track,
    /// Loudest sample since the last [`Recorder::status`], as f32 bits.
    pub(super) peak: AtomicU32,
    /// Frames received in the *current* segment (divided by current rate + previous_seconds).
    pub(super) frames: AtomicU64,
    /// Total seconds recorded in completed segments before the current one, stored as f64 bits.
    prev_seconds_bits: AtomicU64,
    info: Mutex<LiveInfo>,
}

impl Shared {
    fn new(
        track: Track,
        device_id: String,
        device: String,
        default_at_start: Option<String>,
        transport: DeviceTransport,
        rate: u32,
    ) -> Self {
        Self {
            track,
            peak: AtomicU32::new(0),
            frames: AtomicU64::new(0),
            prev_seconds_bits: AtomicU64::new(0f64.to_bits()),
            info: Mutex::new(LiveInfo {
                device_id,
                device,
                default_at_start,
                transport,
                rate,
                problem: None,
                switched: None,
                switch_seq: 0,
            }),
        }
    }

    fn set_problem(&self, msg: Option<String>) {
        self.info.lock().unwrap_or_else(|p| p.into_inner()).problem = msg;
    }

    fn begin_new_segment(&self, device_id: String, device: String, transport: DeviceTransport, rate: u32, reason: Option<SwitchReason>) {
        let mut info = self.info.lock().unwrap_or_else(|p| p.into_inner());
        let old_rate = info.rate.max(1) as f64;
        let prev = f64::from_bits(self.prev_seconds_bits.load(Ordering::Relaxed));
        let done_frames = self.frames.swap(0, Ordering::Relaxed);
        let next_prev = prev + done_frames as f64 / old_rate;
        self.prev_seconds_bits.store(next_prev.to_bits(), Ordering::Relaxed);
        info.device_id = device_id;
        info.device = device.clone();
        info.transport = transport;
        info.rate = rate;
        info.problem = None;
        if let Some(reason) = reason {
            info.switch_seq += 1;
            info.switched = Some(TrackSwitch { seq: info.switch_seq, reason, device });
        }
    }

    fn seconds_with_rate(&self, rate: u32) -> f64 {
        let prev = f64::from_bits(self.prev_seconds_bits.load(Ordering::Relaxed));
        prev + self.frames.load(Ordering::Relaxed) as f64 / rate.max(1) as f64
    }
}

pub(super) struct Chunk {
    /// Seconds since the start of the recording when the buffer arrived.
    pub(super) wall: f64,
    pub(super) samples: Vec<i16>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackStatus {
    pub track: Track,
    /// Loudest sample since the previous status, 0 to 1.
    pub level: f32,
    /// Seconds of audio received across all segments.
    pub seconds: f64,
    /// ID of the device currently recording this track (empty if unknown).
    pub device_id: String,
    /// Name of the device currently recording this track.
    pub device: String,
    /// System default device ID for this track's direction when recording started.
    pub default_at_start: Option<String>,
    /// Transport type of the active device.
    pub transport: DeviceTransport,
    /// Sample rate of the active segment (Hz).
    pub rate: u32,
    /// Most recent automatic or manual switch on this track, if any.
    pub last_switch: Option<TrackSwitch>,
    /// Active unresolved error (cleared once the track reconnects).
    pub problem: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub seconds: f64,
    pub tracks: Vec<TrackStatus>,
    /// Free disk space (bytes) on the volume holding the recording, if known.
    pub free_bytes: Option<u64>,
}

enum RecorderEvent {
    Stop,
    SwitchMicrophone(Option<String>),
    TopologyChanged,
    StreamError { track: Track, generation: u64, message: String },
    #[allow(dead_code)] // Emitted by macOS Core Audio nominal-sample-rate listeners.
    RateChanged { track: Track, generation: u64 },
}

enum ActiveCapture {
    Cpal(cpal::Stream),
    #[cfg(target_os = "macos")]
    MacGlobalTap(macos::GlobalTap),
    #[cfg(windows)]
    WinEndpointLoopback(windows::EndpointLoopback),
}

impl ActiveCapture {
    fn start(&self) -> Result<()> {
        match self {
            ActiveCapture::Cpal(s) => s.play().context("could not start audio stream"),
            #[cfg(target_os = "macos")]
            ActiveCapture::MacGlobalTap(t) => t.start(),
            #[cfg(windows)]
            ActiveCapture::WinEndpointLoopback(l) => l.start(),
        }
    }
}

struct ActiveSegment {
    capture: ActiveCapture,
    writer: Option<JoinHandle<()>>,
    #[cfg(target_os = "macos")]
    _device_watcher: Option<macos::DeviceWatcher>,
    opened_at: Instant,
}

impl ActiveSegment {
    fn close(mut self) {
        // Dropping the capture drops its chunk sender, so the writer flushes and exits cleanly.
        drop(self.capture);
        #[cfg(target_os = "macos")]
        drop(self._device_watcher);
        if let Some(w) = self.writer.take() {
            let _ = w.join();
        }
    }
}

struct TrackRunner {
    track: Track,
    /// Explicit device id chosen by the user, or `None` to follow the OS default automatically.
    pinned_id: Option<String>,
    /// Whether this track uses global (device-independent) system-audio capture.
    global_system: bool,
    /// Include own process in global system-audio capture (recording test only).
    include_self: bool,
    /// Current device id (for detecting default changes).
    current_id: Option<String>,
    /// Number of segments opened so far (1-based).
    segment_index: u32,
    /// Monotonic stream incarnation so stale error callbacks are ignored.
    generation: u64,
    active: Option<ActiveSegment>,
    last_audio_ms: Arc<AtomicU64>,
    last_retry: Instant,
    shared: Arc<Shared>,
    meta: TrackMeta,
}

/// A running recording. Stop it with [`Recorder::stop`]; dropping it stops it too.
pub struct Recorder {
    dir: PathBuf,
    started: Instant,
    shared: Vec<Arc<Shared>>,
    events: Option<mpsc::Sender<RecorderEvent>>,
    thread: Option<JoinHandle<()>>,
}

impl Recorder {
    /// Start recording into `dir` (created; must not hold another recording).
    pub fn start(dir: &Path, opts: Options) -> Result<Recorder> {
        if dir.join(META).exists() {
            bail!("{} already holds a recording", dir.display());
        }
        if opts.system && system_audio() != SystemAudio::Available {
            bail!("the computer's sound cannot be recorded on this system");
        }
        fs::create_dir_all(dir).with_context(|| format!("could not create {}", dir.display()))?;
        let started_cell = Arc::new(OnceLock::<Instant>::new());
        type Ready = Result<(Instant, Vec<Arc<Shared>>)>;
        let (ready_tx, ready_rx) = mpsc::channel::<Ready>();
        let (event_tx, event_rx) = mpsc::channel::<RecorderEvent>();
        let event_tx_thread = event_tx.clone();
        let folder = dir.to_path_buf();

        // Streams and OS audio objects live on one dedicated thread (not all are `Send`).
        let thread = std::thread::Builder::new().name("recorder".into()).spawn(move || {
            run_recorder_thread(folder, opts, started_cell, event_tx_thread, event_rx, ready_tx);
        })?;

        let (started, shared) = match ready_rx.recv() {
            Ok(Ok(ready)) => ready,
            Ok(Err(e)) => {
                let _ = thread.join();
                let _ = fs::remove_dir_all(dir);
                return Err(e);
            }
            Err(_) => {
                let _ = thread.join();
                let _ = fs::remove_dir_all(dir);
                bail!("the recorder stopped unexpectedly");
            }
        };

        Ok(Recorder { dir: dir.to_path_buf(), started, shared, events: Some(event_tx), thread: Some(thread) })
    }

    /// Switch the microphone while recording (`None` = follow the system default). Opens a new
    /// segment on the same timeline so nothing recorded so far is lost.
    pub fn switch_microphone(&self, microphone: Option<String>) -> Result<()> {
        let Some(tx) = &self.events else {
            bail!("recording is not running");
        };
        tx.send(RecorderEvent::SwitchMicrophone(microphone)).map_err(|_| anyhow::anyhow!("recording stopped"))
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn status(&self) -> Status {
        Status {
            seconds: self.started.elapsed().as_secs_f64(),
            tracks: self
                .shared
                .iter()
                .map(|s| {
                    let info = s.info.lock().unwrap_or_else(|p| p.into_inner());
                    TrackStatus {
                        track: s.track,
                        level: f32::from_bits(s.peak.swap(0, Ordering::Relaxed)).min(1.0),
                        seconds: s.seconds_with_rate(info.rate),
                        device_id: info.device_id.clone(),
                        device: info.device.clone(),
                        default_at_start: info.default_at_start.clone(),
                        transport: info.transport,
                        rate: info.rate,
                        last_switch: info.switched.clone(),
                        problem: info.problem.clone(),
                    }
                })
                .collect(),
            free_bytes: free_disk_bytes(&self.dir),
        }
    }

    /// Stop recording and wait until everything is on disk.
    pub fn stop(mut self) -> Result<()> {
        self.halt();
        let mut meta = read_meta(&self.dir)?;
        meta.stopped = true;
        write_json(&self.dir.join(META), &meta)
    }

    fn halt(&mut self) {
        if let Some(tx) = self.events.take() {
            let _ = tx.send(RecorderEvent::Stop);
        }
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl Drop for Recorder {
    fn drop(&mut self) {
        self.halt();
    }
}

fn persist_meta(dir: &Path, started_ms: u64, context: &serde_json::Value, runners: &[TrackRunner]) -> Result<()> {
    let meta = Meta {
        started_ms,
        tracks: runners.iter().map(|r| r.meta.clone()).collect(),
        stopped: false,
        context: context.clone(),
    };
    write_json(&dir.join(META), &meta)
}

fn run_recorder_thread(
    dir: PathBuf,
    opts: Options,
    started_cell: Arc<OnceLock<Instant>>,
    event_tx: mpsc::Sender<RecorderEvent>,
    event_rx: mpsc::Receiver<RecorderEvent>,
    ready_tx: mpsc::Sender<Result<(Instant, Vec<Arc<Shared>>)>>,
) {
    let host = cpal::default_host();
    let mut runners: Vec<TrackRunner> = Vec::new();

    // 1. Open microphone track.
    let mic_runner = match open_initial_mic(&host, &dir, opts.microphone.clone(), &started_cell, &event_tx) {
        Ok(r) => r,
        Err(e) => {
            let _ = ready_tx.send(Err(e));
            return;
        }
    };
    runners.push(mic_runner);

    // 2. Open system-audio track if requested.
    if opts.system {
        let sys_runner = match open_initial_system(&host, &dir, opts.output.clone(), opts.include_self, &started_cell, &event_tx) {
            Ok(r) => r,
            Err(e) => {
                for r in runners {
                    if let Some(a) = r.active {
                        a.close();
                    }
                }
                let _ = ready_tx.send(Err(e));
                return;
            }
        };
        runners.push(sys_runner);
    }

    // Start every stream first (microphone before system tap; on macOS the tap's start may also
    // show the system-audio permission prompt). Audio callbacks ignore buffers until `started_cell`
    // is set right afterwards, so permission prompts never prepend dead silence.
    for r in &runners {
        if let Some(active) = &r.active {
            if let Err(e) = active.capture.start() {
                for runner in runners {
                    if let Some(a) = runner.active {
                        a.close();
                    }
                }
                let _ = ready_tx.send(Err(e));
                return;
            }
        }
    }

    let t0 = *started_cell.get_or_init(Instant::now);
    let t0_ms = now_ms();

    if let Err(e) = persist_meta(&dir, t0_ms, &opts.context, &runners) {
        for r in runners {
            if let Some(a) = r.active {
                a.close();
            }
        }
        let _ = ready_tx.send(Err(e));
        return;
    }

    // Watch OS audio device topology changes (plugging/unplugging Bluetooth, default changes).
    let _topology = spawn_topology_watcher(event_tx.clone());

    let shared_list: Vec<Arc<Shared>> = runners.iter().map(|r| r.shared.clone()).collect();
    let _ = ready_tx.send(Ok((t0, shared_list)));

    // Main watchdog & hot-swap loop.
    let mut last_poll = Instant::now();
    loop {
        let ev = match event_rx.recv_timeout(Duration::from_millis(500)) {
            Ok(ev) => Some(ev),
            Err(mpsc::RecvTimeoutError::Timeout) => None,
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        };

        let mut stop = false;
        let mut switch_mic: Option<Option<String>> = None;
        let mut topology_changed = false;
        let mut mic_needs_reopen: Option<(SwitchReason, Option<String>)> = None;
        let mut sys_needs_reopen: Option<(SwitchReason, Option<String>)> = None;

        let handle = |e: RecorderEvent,
                      stop: &mut bool,
                      switch_mic: &mut Option<Option<String>>,
                      topology_changed: &mut bool,
                      mic_reopen: &mut Option<(SwitchReason, Option<String>)>,
                      sys_reopen: &mut Option<(SwitchReason, Option<String>)>,
                      runners: &[TrackRunner]| {
            match e {
                RecorderEvent::Stop => *stop = true,
                RecorderEvent::SwitchMicrophone(m) => *switch_mic = Some(m),
                RecorderEvent::TopologyChanged => *topology_changed = true,
                RecorderEvent::StreamError { track, generation, message } => {
                    if runners.iter().any(|r| r.track == track && r.generation == generation) {
                        match track {
                            Track::Microphone => *mic_reopen = Some((SwitchReason::Reconnected, Some(message))),
                            Track::System => *sys_reopen = Some((SwitchReason::Reconnected, Some(message))),
                        }
                    }
                }
                RecorderEvent::RateChanged { track, generation } => {
                    if runners.iter().any(|r| r.track == track && r.generation == generation) {
                        match track {
                            Track::Microphone => *mic_reopen = Some((SwitchReason::Reconnected, None)),
                            Track::System => *sys_reopen = Some((SwitchReason::Reconnected, None)),
                        }
                    }
                }
            }
        };

        if let Some(e) = ev {
            handle(e, &mut stop, &mut switch_mic, &mut topology_changed, &mut mic_needs_reopen, &mut sys_needs_reopen, &runners);
            // Debounce bursts of topology/disconnect events (Bluetooth emits 3-4 within 150 ms).
            if !stop && switch_mic.is_none() && (topology_changed || mic_needs_reopen.is_some() || sys_needs_reopen.is_some()) {
                let deadline = Instant::now() + Duration::from_millis(180);
                while let Some(rem) = deadline.checked_duration_since(Instant::now()) {
                    match event_rx.recv_timeout(rem) {
                        Ok(more) => {
                            handle(more, &mut stop, &mut switch_mic, &mut topology_changed, &mut mic_needs_reopen, &mut sys_needs_reopen, &runners);
                            if stop {
                                break;
                            }
                        }
                        Err(_) => break,
                    }
                }
            }
        }
        if stop {
            break;
        }

        // Manual microphone switch requested by the user.
        if let Some(new_mic) = switch_mic {
            if let Some(r) = runners.iter_mut().find(|r| r.track == Track::Microphone) {
                r.pinned_id = new_mic;
                reopen_mic(&host, r, &dir, &started_cell, &event_tx, SwitchReason::Manual);
                let _ = persist_meta(&dir, t0_ms, &opts.context, &runners);
            }
            continue;
        }

        // Periodic check (~1.2 s) catches missed OS events, silent microphone stalls, and retries.
        let polled = last_poll.elapsed() >= Duration::from_millis(1200);
        if polled {
            last_poll = Instant::now();
        }

        let mut meta_dirty = false;

        for r in &mut runners {
            match r.track {
                Track::Microphone => {
                    let mut reason = mic_needs_reopen.as_ref().map(|(why, _)| *why);
                    if let Some((_, Some(msg))) = &mic_needs_reopen {
                        r.shared.set_problem(Some(msg.clone()));
                    }
                    // If following the default mic and the OS default changed, switch cleanly. The
                    // stand-in for a pinned mic that is gone follows the default as well.
                    if reason.is_none() && (topology_changed || polled) && (r.pinned_id.is_none() || r.pinned_id != r.current_id) {
                        let def_id = host.default_input_device().and_then(|d| d.id().ok()).map(|i| i.to_string());
                        if def_id.is_some() && def_id != r.current_id {
                            reason = Some(SwitchReason::DefaultChanged);
                        }
                    }
                    // If a pinned mic disappeared on topology change, fall back to system default.
                    // Once: the stand-in keeps running whatever else is plugged in or out.
                    if reason.is_none() && topology_changed && r.pinned_id == r.current_id {
                        if let Some(pid) = &r.pinned_id {
                            let still_there = host.input_devices().ok().and_then(|d| find(d, pid)).is_some();
                            if !still_there {
                                reason = Some(SwitchReason::Fallback);
                            }
                        }
                    }
                    // Silent stall watchdog for microphones (e.g. hung Bluetooth HFP stream).
                    if reason.is_none() && polled {
                        if let Some(active) = &r.active {
                            if active.opened_at.elapsed() >= Duration::from_secs(4) {
                                let now_elapsed_ms = t0.elapsed().as_millis() as u64;
                                let last_ms = r.last_audio_ms.load(Ordering::Relaxed);
                                if now_elapsed_ms.saturating_sub(last_ms) > 3500 {
                                    reason = Some(SwitchReason::Reconnected);
                                }
                            }
                        } else if r.last_retry.elapsed() >= Duration::from_secs(1) {
                            reason = Some(SwitchReason::Reconnected);
                        }
                    }
                    if let Some(why) = reason {
                        if reopen_mic(&host, r, &dir, &started_cell, &event_tx, why) {
                            meta_dirty = true;
                        }
                    }
                }
                Track::System => {
                    let mut reason = sys_needs_reopen.as_ref().map(|(why, _)| *why);
                    if let Some((_, Some(msg))) = &sys_needs_reopen {
                        r.shared.set_problem(Some(msg.clone()));
                    }
                    if r.global_system {
                        // On macOS, rebuild the Global Process Tap whenever the default output changes
                        // so Core Audio never stalls delivering zero-filled buffers, or if a new
                        // virtual audio-router process (e.g. eqMac) launched/restarted mid-recording.
                        #[cfg(target_os = "macos")]
                        if reason.is_none() && (topology_changed || polled) {
                            let def_id = host.default_output_device().and_then(|d| d.id().ok()).map(|i| i.to_string());
                            if def_id.is_some() && def_id != r.current_id {
                                reason = Some(SwitchReason::DefaultChanged);
                            } else if let Some(ActiveSegment {
                                capture: ActiveCapture::MacGlobalTap(tap),
                                ..
                            }) = &r.active
                            {
                                if tap.has_unexcluded_router_process() {
                                    reason = Some(SwitchReason::DefaultChanged);
                                }
                            }
                        }
                        // On Windows, rebuild Multi-Role Endpoint Loopback whenever either eConsole
                        // or eCommunications default output changes (e.g. plugging in headphones or
                        // connecting Bluetooth earbuds mid-call).
                        #[cfg(windows)]
                        if reason.is_none() && (topology_changed || polled) && r.pinned_id.is_none() {
                            let sig = windows::default_output_signature();
                            // An output that could not be opened is tried again now and then, not
                            // at every look: each try interrupts the one that does work.
                            let missing = matches!((&sig, &r.current_id), (Some(want), Some(have)) if only_missing(have, want));
                            let wait = missing && !topology_changed && r.last_retry.elapsed() < Duration::from_secs(30);
                            if sig.is_some() && sig != r.current_id && !wait {
                                reason = Some(SwitchReason::DefaultChanged);
                            }
                        }
                        if reason.is_none() && r.active.is_none() && r.last_retry.elapsed() >= Duration::from_secs(1) {
                            reason = Some(SwitchReason::Reconnected);
                        }
                    } else {
                        // PerDevice fallback (Windows 10): follow default output / handle disconnect.
                        if reason.is_none() && (topology_changed || polled) && r.pinned_id.is_none() {
                            let def_id = preferred_windows_output(&host).and_then(|d| d.id().ok()).map(|i| i.to_string());
                            if def_id.is_some() && def_id != r.current_id {
                                reason = Some(SwitchReason::DefaultChanged);
                            }
                        }
                        if reason.is_none() && topology_changed {
                            if let Some(pid) = &r.pinned_id {
                                let still_there = host.output_devices().ok().and_then(|d| find(d, pid)).is_some();
                                if !still_there {
                                    reason = Some(SwitchReason::Fallback);
                                }
                            }
                        }
                        if reason.is_none() && r.active.is_none() && r.last_retry.elapsed() >= Duration::from_secs(1) {
                            reason = Some(SwitchReason::Reconnected);
                        }
                    }
                    if let Some(why) = reason {
                        if reopen_system(&host, r, &dir, &started_cell, &event_tx, why) {
                            meta_dirty = true;
                        }
                    }
                }
            }
        }

        if meta_dirty {
            let _ = persist_meta(&dir, t0_ms, &opts.context, &runners);
        }
    }

    // Close all active streams so writers flush every buffered sample to disk.
    for r in runners {
        if let Some(active) = r.active {
            active.close();
        }
    }
}

/// Whether the outputs being recorded (`have`, ids joined by "|") are the wanted ones, less one
/// that could not be opened.
#[cfg(any(windows, test))]
fn only_missing(have: &str, want: &str) -> bool {
    have != want && have.split('|').all(|id| want.split('|').any(|w| w == id))
}

fn spawn_topology_watcher(tx: mpsc::Sender<RecorderEvent>) -> Option<Box<dyn Send>> {
    #[cfg(windows)]
    {
        windows::TopologyWatcher::new(move || {
            let _ = tx.send(RecorderEvent::TopologyChanged);
        })
        .map(|w| Box::new(w) as Box<dyn Send>)
    }
    #[cfg(target_os = "macos")]
    {
        macos::TopologyWatcher::new(move || {
            let _ = tx.send(RecorderEvent::TopologyChanged);
        })
        .map(|w| Box::new(w) as Box<dyn Send>)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = tx;
        None
    }
}

/// On Windows 10 (PerDevice fallback), picks the default output endpoint, checking whether
/// `eCommunications` is a distinct active device (like Bluetooth Hands-Free AG Audio).
#[allow(dead_code)]
fn preferred_windows_output(host: &cpal::Host) -> Option<cpal::Device> {
    #[cfg(windows)]
    {
        if let Some(comm_raw) = windows::communications_output_id() {
            if let Ok(devs) = host.output_devices() {
                for d in devs {
                    if d.id().is_ok_and(|i| i.id() == comm_raw) {
                        if device_transport(&d) == DeviceTransport::Bluetooth {
                            return Some(d);
                        }
                    }
                }
            }
        }
    }
    host.default_output_device()
}

fn resolve_mic(host: &cpal::Host, pinned: Option<&str>) -> Result<(cpal::Device, bool)> {
    if let Some(id) = pinned {
        if let Some(dev) = host.input_devices().ok().and_then(|d| find(d, id)) {
            return Ok((dev, false));
        }
        // Pinned microphone disappeared: fall back to system default automatically.
        let fallback = host.default_input_device().context("no microphone found")?;
        return Ok((fallback, true));
    }
    let dev = host.default_input_device().context("no microphone found")?;
    Ok((dev, false))
}

fn open_initial_mic(
    host: &cpal::Host,
    dir: &Path,
    pinned_id: Option<String>,
    started: &Arc<OnceLock<Instant>>,
    event_tx: &mpsc::Sender<RecorderEvent>,
) -> Result<TrackRunner> {
    let (dev, _) = resolve_mic(host, pinned_id.as_deref())?;
    let (id, name) = describe(&dev).unwrap_or_default();
    let default_at_start = host.default_input_device().and_then(|d| d.id().ok()).map(|i| i.to_string());
    let transport = device_transport(&dev);
    let config = dev.default_input_config().context("could not read microphone configuration")?;
    let rate = config.sample_rate();
    let stem = Track::Microphone.segment_stem(1);
    let shared = Arc::new(Shared::new(Track::Microphone, id.clone(), name.clone(), default_at_start, transport, rate));
    let last_audio_ms = Arc::new(AtomicU64::new(0));
    let active = open_cpal_segment(&dev, Track::Microphone, config, dir, &stem, shared.clone(), started.clone(), last_audio_ms.clone(), 1, event_tx.clone())
        .context("could not record from the microphone")?;
    let seg = SegmentMeta { stem, device: name.clone(), rate };
    Ok(TrackRunner {
        track: Track::Microphone,
        pinned_id,
        global_system: false,
        include_self: false,
        current_id: Some(id),
        segment_index: 1,
        generation: 1,
        active: Some(active),
        last_audio_ms,
        last_retry: Instant::now(),
        shared,
        meta: TrackMeta { track: Track::Microphone, device: name, rate, segments: vec![seg] },
    })
}

fn reopen_mic(
    host: &cpal::Host,
    r: &mut TrackRunner,
    dir: &Path,
    started: &Arc<OnceLock<Instant>>,
    event_tx: &mpsc::Sender<RecorderEvent>,
    requested_reason: SwitchReason,
) -> bool {
    r.last_retry = Instant::now();
    if let Some(old) = r.active.take() {
        old.close();
    }
    let (dev, fell_back) = match resolve_mic(host, r.pinned_id.as_deref()) {
        Ok(v) => v,
        Err(e) => {
            r.shared.set_problem(Some(e.to_string()));
            return false;
        }
    };
    let (id, name) = describe(&dev).unwrap_or_default();
    let transport = device_transport(&dev);
    let config = match dev.default_input_config() {
        Ok(c) => c,
        Err(e) => {
            r.shared.set_problem(Some(e.to_string()));
            return false;
        }
    };
    let rate = config.sample_rate();
    let next_idx = r.segment_index + 1;
    let next_gen = r.generation + 1;
    let stem = Track::Microphone.segment_stem(next_idx);
    let now_ms_elapsed = started.get().map(|t| t.elapsed().as_millis() as u64).unwrap_or(0);
    r.last_audio_ms.store(now_ms_elapsed, Ordering::Relaxed);

    let active = match open_cpal_segment(&dev, Track::Microphone, config, dir, &stem, r.shared.clone(), started.clone(), r.last_audio_ms.clone(), next_gen, event_tx.clone()) {
        Ok(a) => a,
        Err(e) => {
            r.shared.set_problem(Some(e.to_string()));
            return false;
        }
    };
    if let Err(e) = active.capture.start() {
        active.close();
        r.shared.set_problem(Some(e.to_string()));
        return false;
    }

    let reason = if fell_back { SwitchReason::Fallback } else { requested_reason };
    r.segment_index = next_idx;
    r.generation = next_gen;
    r.current_id = Some(id.clone());
    r.active = Some(active);
    r.meta.segments.push(SegmentMeta { stem, device: name.clone(), rate });
    r.shared.begin_new_segment(id, name, transport, rate, Some(reason));
    true
}

fn open_initial_system(
    host: &cpal::Host,
    dir: &Path,
    pinned_output: Option<String>,
    include_self: bool,
    started: &Arc<OnceLock<Instant>>,
    event_tx: &mpsc::Sender<RecorderEvent>,
) -> Result<TrackRunner> {
    let want_global = system_audio_mode() == SystemAudioMode::Global;
    if want_global {
        match open_global_system_segment(host, dir, 1, 1, pinned_output.as_deref(), include_self, None, started, event_tx) {
            Ok((active, shared, seg, current_id)) => {
                return Ok(TrackRunner {
                    track: Track::System,
                    pinned_id: pinned_output,
                    global_system: true,
                    include_self,
                    current_id,
                    segment_index: 1,
                    generation: 1,
                    active: Some(active),
                    last_audio_ms: Arc::new(AtomicU64::new(0)),
                    last_retry: Instant::now(),
                    shared,
                    meta: TrackMeta { track: Track::System, device: seg.device.clone(), rate: seg.rate, segments: vec![seg] },
                });
            }
            Err(e) => {
                // On macOS, a permission denial or Core Audio tap failure must surface directly
                // (falling back to cpal would hit the same tap API or fail on duplex USB headsets).
                #[cfg(target_os = "macos")]
                return Err(e).context("could not record the computer's sound");
                // On Windows, if Process Loopback unexpectedly fails, fall back cleanly to endpoint loopback.
                #[cfg(not(target_os = "macos"))]
                let _ = e;
            }
        }
    }

    // PerDevice WASAPI loopback (Windows 10 fallback or explicit endpoint).
    let dev = match pinned_output.as_deref() {
        Some(id) => output_device(host, Some(id))?,
        None => preferred_windows_output(host).or_else(|| host.default_output_device()).context("no sound output found")?,
    };
    let (id, name) = describe(&dev).unwrap_or_default();
    let default_at_start = host.default_output_device().and_then(|d| d.id().ok()).map(|i| i.to_string());
    let transport = device_transport(&dev);
    let config = dev.default_output_config().context("could not read sound output configuration")?;
    let rate = config.sample_rate();
    let stem = Track::System.segment_stem(1);
    let shared = Arc::new(Shared::new(Track::System, id.clone(), name.clone(), default_at_start, transport, rate));
    let last_audio_ms = Arc::new(AtomicU64::new(0));
    let active = open_cpal_segment(&dev, Track::System, config, dir, &stem, shared.clone(), started.clone(), last_audio_ms.clone(), 1, event_tx.clone())
        .context("could not record the computer's sound")?;
    let seg = SegmentMeta { stem, device: name.clone(), rate };
    Ok(TrackRunner {
        track: Track::System,
        pinned_id: pinned_output,
        global_system: false,
        include_self,
        current_id: Some(id),
        segment_index: 1,
        generation: 1,
        active: Some(active),
        last_audio_ms,
        last_retry: Instant::now(),
        shared,
        meta: TrackMeta { track: Track::System, device: name, rate, segments: vec![seg] },
    })
}

fn reopen_system(
    host: &cpal::Host,
    r: &mut TrackRunner,
    dir: &Path,
    started: &Arc<OnceLock<Instant>>,
    event_tx: &mpsc::Sender<RecorderEvent>,
    requested_reason: SwitchReason,
) -> bool {
    r.last_retry = Instant::now();
    if let Some(old) = r.active.take() {
        old.close();
    }
    let next_idx = r.segment_index + 1;
    let next_gen = r.generation + 1;

    if r.global_system {
        match open_global_system_segment(host, dir, next_idx, next_gen, r.pinned_id.as_deref(), r.include_self, Some(r.shared.clone()), started, event_tx) {
            Ok((active, _, seg, current_id)) => {
                if let Err(e) = active.capture.start() {
                    active.close();
                    r.shared.set_problem(Some(e.to_string()));
                    return false;
                }
                let transport = host.default_output_device().map(|d| device_transport(&d)).unwrap_or(DeviceTransport::Other);
                r.segment_index = next_idx;
                r.generation = next_gen;
                let dev_id = current_id.clone().unwrap_or_default();
                r.current_id = current_id;
                r.active = Some(active);
                let dev_name = seg.device.clone();
                let rate = seg.rate;
                r.meta.segments.push(seg);
                r.shared.begin_new_segment(dev_id, dev_name, transport, rate, Some(requested_reason));
                return true;
            }
            Err(e) => {
                r.shared.set_problem(Some(e.to_string()));
                return false;
            }
        }
    }

    // PerDevice fallback.
    let (dev, fell_back) = match r.pinned_id.as_deref() {
        Some(id) => match host.output_devices().ok().and_then(|d| find(d, id)) {
            Some(d) => (d, false),
            None => match preferred_windows_output(host).or_else(|| host.default_output_device()) {
                Some(d) => (d, true),
                None => {
                    r.shared.set_problem(Some("no sound output found".into()));
                    return false;
                }
            },
        },
        None => match preferred_windows_output(host).or_else(|| host.default_output_device()) {
            Some(d) => (d, false),
            None => {
                r.shared.set_problem(Some("no sound output found".into()));
                return false;
            }
        },
    };
    let (id, name) = describe(&dev).unwrap_or_default();
    let transport = device_transport(&dev);
    let config = match dev.default_output_config() {
        Ok(c) => c,
        Err(e) => {
            r.shared.set_problem(Some(e.to_string()));
            return false;
        }
    };
    let rate = config.sample_rate();
    let stem = Track::System.segment_stem(next_idx);
    let active = match open_cpal_segment(&dev, Track::System, config, dir, &stem, r.shared.clone(), started.clone(), r.last_audio_ms.clone(), next_gen, event_tx.clone()) {
        Ok(a) => a,
        Err(e) => {
            r.shared.set_problem(Some(e.to_string()));
            return false;
        }
    };
    if let Err(e) = active.capture.start() {
        active.close();
        r.shared.set_problem(Some(e.to_string()));
        return false;
    }
    let reason = if fell_back { SwitchReason::Fallback } else { requested_reason };
    r.segment_index = next_idx;
    r.generation = next_gen;
    r.current_id = Some(id.clone());
    r.active = Some(active);
    r.meta.segments.push(SegmentMeta { stem, device: name.clone(), rate });
    r.shared.begin_new_segment(id, name, transport, rate, Some(reason));
    true
}

#[allow(unused_variables, clippy::too_many_arguments)]
fn open_global_system_segment(
    host: &cpal::Host,
    dir: &Path,
    index: u32,
    generation: u64,
    pinned_output: Option<&str>,
    include_self: bool,
    existing_shared: Option<Arc<Shared>>,
    started: &Arc<OnceLock<Instant>>,
    event_tx: &mpsc::Sender<RecorderEvent>,
) -> Result<(ActiveSegment, Arc<Shared>, SegmentMeta, Option<String>)> {
    let default_out = host.default_output_device();
    let (cur_id, cur_name) = default_out
        .as_ref()
        .and_then(describe)
        .map(|(id, name)| (Some(id), name))
        .unwrap_or((None, "System audio".into()));
    let cur_transport = default_out.as_ref().map(device_transport).unwrap_or(DeviceTransport::Other);
    let stem = Track::System.segment_stem(index);
    let last_audio_ms = Arc::new(AtomicU64::new(0));

    #[cfg(target_os = "macos")]
    {
        let dev_id = cur_id.clone().unwrap_or_default();
        let shared = existing_shared.unwrap_or_else(|| {
            Arc::new(Shared::new(Track::System, dev_id, cur_name.clone(), cur_id.clone(), cur_transport, OUTPUT_RATE))
        });
        let (tx, rx) = mpsc::channel::<Chunk>();
        let writer = spawn_writer(dir, &stem, rx, shared.clone())?;
        let tap = macos::GlobalTap::open(include_self, tx, shared.clone(), started.clone(), last_audio_ms)?;
        let rate = tap.rate();
        if let Ok(mut info) = shared.info.lock() {
            info.rate = rate;
        }
        // Also watch the active default output device's sample rate so a Bluetooth A2DP ↔ HFP
        // profile switch (same UID, 44.1 kHz → 16 kHz) rebuilds the tap cleanly in a new segment.
        let _device_watcher = default_out.as_ref().and_then(|d| d.id().ok()).and_then(|id| {
            let rate_tx = event_tx.clone();
            macos::DeviceWatcher::new(id.id(), move || {
                let _ = rate_tx.send(RecorderEvent::RateChanged { track: Track::System, generation });
            })
        });
        let seg = SegmentMeta { stem, device: cur_name, rate };
        let active = ActiveSegment {
            capture: ActiveCapture::MacGlobalTap(tap),
            writer: Some(writer),
            _device_watcher,
            opened_at: Instant::now(),
        };
        return Ok((active, shared, seg, cur_id));
    }

    #[cfg(windows)]
    {
        let pinned_raw_id = pinned_output.and_then(|id| {
            host.output_devices()
                .ok()
                .and_then(|d| find(d, id))
                .and_then(|d| d.id().ok())
                .map(|i| i.id().to_string())
        });
        let dev_id = cur_id.clone().unwrap_or_default();
        let shared = existing_shared.unwrap_or_else(|| {
            Arc::new(Shared::new(Track::System, dev_id, cur_name.clone(), cur_id.clone(), cur_transport, OUTPUT_RATE))
        });
        let (tx, rx) = mpsc::channel::<Chunk>();
        let writer = spawn_writer(dir, &stem, rx, shared.clone())?;
        let err_tx = event_tx.clone();
        let loopback = windows::EndpointLoopback::open(
            pinned_raw_id,
            tx,
            shared.clone(),
            started.clone(),
            last_audio_ms,
            Box::new(move |msg| {
                let _ = err_tx.send(RecorderEvent::StreamError { track: Track::System, generation, message: msg });
            }),
        )?;
        let label = loopback.device_label().to_string();
        let sig = loopback.signature().to_string();
        if let Ok(mut info) = shared.info.lock() {
            info.device = label.clone();
            info.device_id = sig.clone();
        }
        let seg = SegmentMeta { stem, device: label, rate: OUTPUT_RATE };
        let active = ActiveSegment {
            capture: ActiveCapture::WinEndpointLoopback(loopback),
            writer: Some(writer),
            opened_at: Instant::now(),
        };
        return Ok((active, shared, seg, Some(sig)));
    }

    #[cfg(not(any(target_os = "macos", windows)))]
    {
        bail!("global system audio capture is not available on this platform")
    }
}

#[allow(clippy::too_many_arguments)]
fn open_cpal_segment(
    device: &cpal::Device,
    track: Track,
    config: cpal::SupportedStreamConfig,
    dir: &Path,
    stem: &str,
    shared: Arc<Shared>,
    started: Arc<OnceLock<Instant>>,
    last_audio_ms: Arc<AtomicU64>,
    generation: u64,
    event_tx: mpsc::Sender<RecorderEvent>,
) -> Result<ActiveSegment> {
    let channels = config.channels().max(1) as usize;
    let format = config.sample_format();
    let (tx, rx) = mpsc::channel::<Chunk>();
    let writer = spawn_writer(dir, stem, rx, shared.clone())?;

    let err_tx = event_tx.clone();
    let on_error = move |e: cpal::Error| {
        if !matches!(e.kind(), cpal::ErrorKind::Xrun | cpal::ErrorKind::RealtimeDenied) {
            let _ = err_tx.send(RecorderEvent::StreamError { track, generation, message: e.to_string() });
        }
    };
    let config: cpal::StreamConfig = config.into();
    let stream = match format {
        cpal::SampleFormat::F32 => device.build_input_stream(config, callback::<f32>(tx, shared.clone(), channels, started, last_audio_ms), on_error, None),
        cpal::SampleFormat::I16 => device.build_input_stream(config, callback::<i16>(tx, shared.clone(), channels, started, last_audio_ms), on_error, None),
        cpal::SampleFormat::I32 => device.build_input_stream(config, callback::<i32>(tx, shared.clone(), channels, started, last_audio_ms), on_error, None),
        cpal::SampleFormat::U16 => device.build_input_stream(config, callback::<u16>(tx, shared.clone(), channels, started, last_audio_ms), on_error, None),
        cpal::SampleFormat::F64 => device.build_input_stream(config, callback::<f64>(tx, shared.clone(), channels, started, last_audio_ms), on_error, None),
        other => bail!("unsupported sample format {other}"),
    }?;

    #[cfg(target_os = "macos")]
    let _device_watcher = device.id().ok().and_then(|id| {
        let rate_tx = event_tx;
        macos::DeviceWatcher::new(id.id(), move || {
            let _ = rate_tx.send(RecorderEvent::RateChanged { track, generation });
        })
    });

    Ok(ActiveSegment {
        capture: ActiveCapture::Cpal(stream),
        writer: Some(writer),
        #[cfg(target_os = "macos")]
        _device_watcher,
        opened_at: Instant::now(),
    })
}

/// The audio callback: mix the channels down, note the level and hand the buffer to the writer.
fn callback<T>(
    tx: mpsc::Sender<Chunk>,
    shared: Arc<Shared>,
    channels: usize,
    started: Arc<OnceLock<Instant>>,
    last_audio_ms: Arc<AtomicU64>,
) -> impl FnMut(&[T], &cpal::InputCallbackInfo) + Send + 'static
where
    T: SizedSample,
    f32: FromSample<T>,
{
    move |data: &[T], _| {
        let Some(t0) = started.get() else {
            return;
        };
        let wall = t0.elapsed().as_secs_f64();
        let mut samples = Vec::with_capacity(data.len() / channels);
        let mut peak = 0f32;
        let scale = 1.0 / channels as f32;
        for frame in data.chunks_exact(channels) {
            let v = frame.iter().map(|&x| f32::from_sample_(x)).sum::<f32>() * scale;
            peak = peak.max(v.abs());
            samples.push(f32_to_i16(v));
        }
        if samples.is_empty() {
            return;
        }
        shared.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
        shared.frames.fetch_add(samples.len() as u64, Ordering::Relaxed);
        last_audio_ms.store((wall * 1000.0) as u64, Ordering::Relaxed);
        let _ = tx.send(Chunk { wall, samples });
    }
}

/// A file that only grows. A write that fails half way leaves it as it was.
trait Grow: Send {
    fn append(&mut self, bytes: &[u8]) -> std::io::Result<()>;
}

struct Growing {
    file: File,
    len: u64,
}

impl Grow for Growing {
    fn append(&mut self, bytes: &[u8]) -> std::io::Result<()> {
        let written = self.file.seek(SeekFrom::Start(self.len)).and_then(|_| self.file.write_all(bytes));
        match written {
            Ok(()) => self.len += bytes.len() as u64,
            Err(_) => drop(self.file.set_len(self.len)),
        }
        written
    }
}

/// Adds up the sound of outputs that play at the same time (Windows: the default output and the
/// one for calls). Each hands over its packets at its own moments, so one look finds two of the
/// one and one of the other. What is ahead waits for the rest: adding up what happens to be there
/// cuts silences into the voices and makes the track longer than the call.
#[cfg(any(windows, test))]
pub(super) struct Mixer {
    waiting: Vec<std::collections::VecDeque<f32>>,
    /// When each output last had sound (seconds since the start).
    heard: Vec<f64>,
}

#[cfg(any(windows, test))]
impl Mixer {
    /// An output without a packet for this long (seconds) is not playing.
    const IDLE: f64 = 0.06;
    /// More than this ahead of the others is a faster clock, not an early packet.
    const MOST_AHEAD: usize = OUTPUT_RATE as usize / 10;

    pub(super) fn new(outputs: usize) -> Self {
        Self { waiting: vec![Default::default(); outputs], heard: vec![f64::NEG_INFINITY; outputs] }
    }

    pub(super) fn push(&mut self, output: usize, samples: &[f32], wall: f64) {
        if !samples.is_empty() {
            self.waiting[output].extend(samples);
            self.heard[output] = wall;
        }
    }

    /// Whether any output is playing at `wall`.
    pub(super) fn playing(&self, wall: f64) -> bool {
        self.heard.iter().any(|h| wall - h < Self::IDLE)
    }

    /// The sound that every playing output has handed over by `wall`.
    pub(super) fn mix(&mut self, wall: f64, out: &mut Vec<f32>) {
        let ready = self.waiting.iter().zip(&self.heard).filter(|(_, h)| wall - **h < Self::IDLE).map(|(w, _)| w.len()).min();
        let n = ready.unwrap_or_else(|| self.waiting.iter().map(|w| w.len()).max().unwrap_or(0));
        out.clear();
        out.resize(n, 0.0);
        for waiting in &mut self.waiting {
            let take = n.min(waiting.len());
            for (sum, v) in out.iter_mut().zip(waiting.drain(..take)) {
                *sum += v;
            }
            if waiting.len() > Self::MOST_AHEAD {
                waiting.drain(..waiting.len() - Self::MOST_AHEAD / 5);
            }
        }
    }
}

/// Most sound kept in memory while it cannot be written: about ten minutes of one track.
const MOST_UNWRITTEN: usize = 60 << 20;

/// Writes one segment's samples and arrival times as they come, every second. What cannot be
/// written (a full disk) is kept and tried again, so the recording goes on once there is room.
fn spawn_writer(dir: &Path, stem: &str, rx: mpsc::Receiver<Chunk>, shared: Arc<Shared>) -> Result<JoinHandle<()>> {
    let open = |ext: &str| -> Result<Growing> { Ok(Growing { file: File::create(dir.join(format!("{stem}.{ext}")))?, len: 0 }) };
    let (pcm, times) = (open("pcm")?, open("times")?);
    let name = format!("recorder-{stem}");
    Ok(std::thread::Builder::new().name(name).spawn(move || write_segment(rx, pcm, times, &shared, Duration::from_secs(1)))?)
}

fn write_segment(rx: mpsc::Receiver<Chunk>, mut pcm: impl Grow, mut times: impl Grow, shared: &Shared, every: Duration) {
    let (mut samples, mut arrivals) = (Vec::<u8>::new(), Vec::<u8>::new());
    let mut frame = 0u64;
    let mut failing = false;
    // The samples first: arrival times never speak of samples that are not there.
    let mut flush = |samples: &mut Vec<u8>, arrivals: &mut Vec<u8>| {
        let written = (|| -> std::io::Result<()> {
            for (file, waiting) in [(&mut pcm as &mut dyn Grow, samples), (&mut times as &mut dyn Grow, arrivals)] {
                if !waiting.is_empty() {
                    file.append(waiting)?;
                    waiting.clear();
                }
            }
            Ok(())
        })();
        match written {
            Ok(()) if failing => {
                failing = false;
                shared.set_problem(None);
            }
            Ok(()) => {}
            Err(e) => {
                failing = true;
                shared.set_problem(Some(format!("could not write the recording: {e}")));
            }
        }
    };
    let mut flushed = Instant::now();
    for chunk in rx {
        // Left out when there is no room for it anywhere; it becomes a silence on the timeline.
        if samples.len() < MOST_UNWRITTEN {
            samples.extend(chunk.samples.iter().flat_map(|s| s.to_le_bytes()));
            arrivals.extend(format!("{:.6} {} {}\n", chunk.wall, frame, chunk.samples.len()).into_bytes());
            frame += chunk.samples.len() as u64;
        }
        if flushed.elapsed() >= every {
            flush(&mut samples, &mut arrivals);
            flushed = Instant::now();
        }
    }
    flush(&mut samples, &mut arrivals);
}

// ---------------------------------------------------------------------------------------------
// Lining the tracks (and segments) up
// ---------------------------------------------------------------------------------------------

/// One audio buffer as the writer noted it.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Arrival {
    /// Seconds since the start of the recording when the buffer arrived.
    wall: f64,
    /// Index of its first sample in the segment's file.
    start: u64,
    frames: u64,
}

/// A stretch of a segment without interruptions: sample `frame` plays at `wall`, linearly
/// between the knots.
#[derive(Debug, Clone)]
struct Run {
    knots: Vec<(f64, f64)>,
}

impl Run {
    fn start(&self) -> f64 {
        self.knots[0].1
    }
    fn end(&self) -> f64 {
        self.knots[self.knots.len() - 1].1
    }
}

/// A silence in the arrivals longer than this is a gap in the segment (on Windows the
/// computer's sound stops while nothing plays) rather than a late buffer.
const GAP: f64 = 0.25;
/// How far a buffer can be held up before it arrives (seconds of audio looked ahead).
const SETTLE: f64 = 2.0;
/// Distance between knots in seconds of audio.
const KNOT: f64 = 1.0;

/// When each sample of a segment was recorded, from the arrival times of its buffers.
///
/// A buffer arrives a little after it was recorded, sometimes much later when the computer is
/// busy, never earlier. So the lowest delay around a sample is the best estimate of when it was
/// recorded. A delay that jumps up and stays up is a gap: nothing was recorded in between.
fn time_map(arrivals: &[Arrival], rate: f64) -> Vec<Run> {
    let points: Vec<&Arrival> = arrivals.iter().filter(|a| a.frames > 0).collect();
    if points.is_empty() {
        return Vec::new();
    }
    let ends: Vec<f64> = points.iter().map(|a| (a.start + a.frames) as f64).collect();
    let delay: Vec<f64> = points.iter().zip(&ends).map(|(a, &e)| a.wall - e / rate).collect();

    // The lowest delay from each buffer to SETTLE seconds of audio later (a sliding minimum).
    let n = points.len();
    let mut ahead = vec![0.0; n];
    let mut window: std::collections::VecDeque<usize> = std::collections::VecDeque::new();
    let mut j = n;
    for i in (0..n).rev() {
        while window.back().is_some_and(|&k| delay[k] >= delay[i]) {
            window.pop_back();
        }
        window.push_back(i);
        while j > i && ends[j - 1] - ends[i] > SETTLE * rate {
            j -= 1;
            if window.front() == Some(&j) {
                window.pop_front();
            }
        }
        ahead[i] = delay[*window.front().unwrap()];
    }

    let mut runs = Vec::new();
    let mut from = 0;
    for i in 1..=n {
        if i == n || ahead[i] - ahead[i - 1] > GAP {
            runs.push(run_knots(&points[from..i], &ends[from..i], &delay[from..i], rate));
            from = i;
        }
    }
    runs
}

fn run_knots(points: &[&Arrival], ends: &[f64], delay: &[f64], rate: f64) -> Run {
    let lowest = |frame: f64| -> f64 {
        let lo = ends.partition_point(|&e| e < frame - KNOT * rate);
        let hi = ends.partition_point(|&e| e <= frame + KNOT * rate).max(lo + 1).min(ends.len());
        let lo = lo.min(hi - 1);
        delay[lo..hi].iter().copied().fold(f64::INFINITY, f64::min)
    };
    let first = points[0].start as f64;
    let last = ends[ends.len() - 1];
    let mut frames = vec![first];
    let mut f = first + KNOT * rate;
    while f < last {
        frames.push(f);
        f += KNOT * rate;
    }
    frames.push(last);
    let mut knots: Vec<(f64, f64)> = Vec::with_capacity(frames.len());
    for f in frames {
        let mut wall = f / rate + lowest(f);
        if let Some(&(pf, pw)) = knots.last() {
            // Time only moves forward, and not much faster or slower than the clock.
            wall = wall.clamp(pw + 0.9 * (f - pf) / rate, pw + 1.1 * (f - pf) / rate);
        }
        knots.push((f, wall));
    }
    Run { knots }
}

fn read_arrivals(path: &Path) -> Result<Vec<Arrival>> {
    let file = File::open(path).with_context(|| format!("could not open {}", path.display()))?;
    let mut out = Vec::new();
    for line in BufReader::new(file).lines() {
        let line = line?;
        let mut parts = line.split_whitespace();
        // The last line may be half written when the recording was cut short.
        let (Some(wall), Some(start), Some(frames)) = (parts.next(), parts.next(), parts.next()) else { break };
        let (Ok(wall), Ok(start), Ok(frames)) = (wall.parse(), start.parse(), frames.parse()) else { break };
        out.push(Arrival { wall, start, frames });
    }
    Ok(out)
}

/// Segments in the folder that `recording.json` does not list: it could not be written when they
/// were opened (a full disk, a virus scanner holding the file) or the app crashed just then.
/// Their sample rate follows from the arrival times.
fn unlisted_segments(dir: &Path, track: &TrackMeta) -> Vec<SegmentMeta> {
    let listed = track.segments.len() as u32;
    if listed == 0 {
        return Vec::new(); // from before there were segments
    }
    (listed + 1..)
        .map(|i| track.track.segment_stem(i))
        .take_while(|stem| dir.join(format!("{stem}.pcm")).exists())
        .filter_map(|stem| {
            let rate = guess_rate(&read_arrivals(&dir.join(format!("{stem}.times"))).ok()?)?;
            Some(SegmentMeta { stem, device: String::new(), rate })
        })
        .collect()
}

/// The usual sample rate closest to the speed at which the buffers came in (`None` for less
/// than half a second, which says too little).
fn guess_rate(arrivals: &[Arrival]) -> Option<u32> {
    const USUAL: [u32; 10] = [8_000, 11_025, 16_000, 22_050, 24_000, 32_000, 44_100, 48_000, 88_200, 96_000];
    // Per second or so, and the middle one of those: a silence without buffers slows a few down.
    let mut speeds = Vec::new();
    let mut from = arrivals.first()?;
    for a in arrivals {
        if a.wall - from.wall >= 1.0 {
            speeds.push(((a.start + a.frames) - (from.start + from.frames)) as f64 / (a.wall - from.wall));
            from = a;
        }
    }
    if speeds.is_empty() {
        let last = arrivals.last()?;
        if last.wall - from.wall < 0.5 {
            return None;
        }
        speeds.push(((last.start + last.frames) - (from.start + from.frames)) as f64 / (last.wall - from.wall));
    }
    speeds.sort_by(f64::total_cmp);
    let speed = speeds[speeds.len() / 2].max(1.0);
    USUAL.into_iter().min_by(|&a, &b| (a as f64 / speed).ln().abs().total_cmp(&(b as f64 / speed).ln().abs()))
}

/// Reads a segment's samples front to back, keeping a few seconds behind the read position.
struct Samples {
    file: BufReader<File>,
    buf: Vec<i16>,
    /// Index of `buf[0]` in the file.
    base: u64,
    /// Samples in the file that the arrival times cover (a cut-short file may hold more).
    len: u64,
    done: bool,
}

impl Samples {
    fn open(path: &Path, len: u64) -> Result<Self> {
        let file = File::open(path).with_context(|| format!("could not open {}", path.display()))?;
        Ok(Samples { file: BufReader::with_capacity(1 << 20, file), buf: Vec::new(), base: 0, len, done: false })
    }

    fn get(&mut self, i: u64) -> Result<f32> {
        if i < self.base || i >= self.len {
            return Ok(0.0);
        }
        while i >= self.base + self.buf.len() as u64 && !self.done {
            let keep_from = i.saturating_sub(1 << 19).max(self.base);
            let drop = (keep_from - self.base) as usize;
            if drop > 1 << 20 {
                self.buf.drain(..drop);
                self.base = keep_from;
            }
            let mut bytes = vec![0u8; 1 << 17];
            let n = read_full(&mut self.file, &mut bytes)?;
            if n < bytes.len() {
                self.done = true;
            }
            self.buf.extend(bytes[..n - n % 2].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])));
        }
        Ok(self.buf.get((i - self.base) as usize).map(|&s| s as f32 / 32768.0).unwrap_or(0.0))
    }

    /// The sample at a fractional position, linearly between its neighbours.
    fn at(&mut self, pos: f64) -> Result<f32> {
        if pos < 0.0 {
            return Ok(0.0);
        }
        let i = pos.floor();
        let frac = (pos - i) as f32;
        let a = self.get(i as u64)?;
        if frac == 0.0 {
            return Ok(a);
        }
        let b = self.get(i as u64 + 1)?;
        Ok(a + (b - a) * frac)
    }
}

fn read_full(r: &mut impl Read, buf: &mut [u8]) -> std::io::Result<usize> {
    let mut n = 0;
    while n < buf.len() {
        match r.read(&mut buf[n..])? {
            0 => break,
            k => n += k,
        }
    }
    Ok(n)
}

/// One segment placed on the common timeline.
struct PlacedSegment {
    runs: Vec<Run>,
    samples: Samples,
    run: usize,
    knot: usize,
}

impl PlacedSegment {
    fn start(&self) -> f64 {
        self.runs.first().map(Run::start).unwrap_or(0.0)
    }

    fn end(&self) -> f64 {
        self.runs.last().map(Run::end).unwrap_or(0.0)
    }

    /// The segment's sound at `t` seconds; times must come in increasing order.
    fn at(&mut self, t: f64) -> Result<f32> {
        while self.run + 1 < self.runs.len() && t >= self.runs[self.run + 1].start() {
            self.run += 1;
            self.knot = 0;
        }
        let Some(run) = self.runs.get(self.run) else { return Ok(0.0) };
        if t < run.start() || t > run.end() {
            return Ok(0.0);
        }
        while self.knot + 2 < run.knots.len() && run.knots[self.knot + 1].1 <= t {
            self.knot += 1;
        }
        let (f0, w0) = run.knots[self.knot];
        let (f1, w1) = run.knots[self.knot + 1];
        let pos = if w1 > w0 { f0 + (t - w0) * (f1 - f0) / (w1 - w0) } else { f0 };
        self.samples.at(pos)
    }
}

/// One track (possibly spanning multiple segments across device or sample-rate switches) placed on
/// the common timeline.
struct PlacedTrack {
    segments: Vec<PlacedSegment>,
    seg: usize,
}

impl PlacedTrack {
    fn end(&self) -> f64 {
        self.segments.iter().map(PlacedSegment::end).fold(0.0, f64::max)
    }

    fn at(&mut self, t: f64) -> Result<f32> {
        while self.seg + 1 < self.segments.len() && t >= self.segments[self.seg + 1].start() {
            self.seg += 1;
        }
        let Some(seg) = self.segments.get_mut(self.seg) else { return Ok(0.0) };
        seg.at(t)
    }
}

/// The finished recording: microphone left and the computer's sound right, or only the
/// microphone.
pub struct Rendered {
    pub channels: u16,
    pub seconds: f64,
    /// Loudest sample (0..=1) rendered on each channel.
    pub channel_peaks: Vec<f32>,
}

/// Line up every segment of every track in a recording folder and hand them out as interleaved
/// 16-bit samples at [`OUTPUT_RATE`], in blocks of about a second. Works on recordings that were
/// cut short or switched devices mid-call.
pub fn render(dir: &Path, mut sink: impl FnMut(&[i16]) -> Result<()>) -> Result<Rendered> {
    let meta = read_meta(dir)?;
    let mut placed: Vec<PlacedTrack> = Vec::new();
    for t in &meta.tracks {
        let mut segs = t.effective_segments();
        segs.extend(unlisted_segments(dir, t));
        let mut placed_segs = Vec::new();
        for seg in &segs {
            if seg.rate == 0 {
                bail!("invalid track sample rate (0 Hz)");
            }
            let times_path = dir.join(format!("{}.times", seg.stem));
            let pcm_path = dir.join(format!("{}.pcm", seg.stem));
            // If a trailing segment failed before writing anything, skip it as long as earlier
            // segments exist (for a single-segment recording, missing files are still an error).
            if segs.len() > 1 && (!times_path.exists() || !pcm_path.exists()) {
                continue;
            }
            let arrivals = read_arrivals(&times_path)?;
            let len = arrivals.last().map(|a| a.start + a.frames).unwrap_or(0);
            let on_disk = fs::metadata(&pcm_path).map(|m| m.len() / 2).unwrap_or(0);
            let runs = time_map(&arrivals, seg.rate as f64);
            if runs.is_empty() {
                continue;
            }
            placed_segs.push(PlacedSegment {
                runs,
                samples: Samples::open(&pcm_path, len.min(on_disk))?,
                run: 0,
                knot: 0,
            });
        }
        placed_segs.sort_by(|a, b| a.start().total_cmp(&b.start()));
        placed.push(PlacedTrack { segments: placed_segs, seg: 0 });
    }
    if placed.is_empty() {
        bail!("the recording has no tracks");
    }
    let seconds = placed.iter().map(PlacedTrack::end).fold(0.0, f64::max);
    let total = (seconds * OUTPUT_RATE as f64).ceil() as u64;
    let channels = placed.len();
    let mut channel_peaks = vec![0f32; channels];
    let mut block = Vec::with_capacity(OUTPUT_RATE as usize * channels);
    let mut k = 0u64;
    while k < total {
        block.clear();
        let n = (total - k).min(OUTPUT_RATE as u64);
        for i in k..k + n {
            let t = i as f64 / OUTPUT_RATE as f64;
            for (ch, p) in placed.iter_mut().enumerate() {
                let sample = p.at(t)?;
                channel_peaks[ch] = channel_peaks[ch].max(sample.abs());
                block.push(f32_to_i16(sample));
            }
        }
        sink(&block)?;
        k += n;
    }
    Ok(Rendered { channels: channels as u16, seconds, channel_peaks })
}

/// Render a recording folder into an AAC file (`.m4a`) at `out`.
pub fn finish(dir: &Path, out: &Path) -> Result<Rendered> {
    use std::process::Stdio;
    let meta = read_meta(dir)?;
    let channels = meta.tracks.len().max(1);
    let part = out.with_extension("part.m4a");
    let mut cmd = crate::ffmpeg::ffmpeg_command();
    cmd.arg("-y");
    cmd.args(["-f", "s16le", "-ar", &OUTPUT_RATE.to_string(), "-ac", &channels.to_string(), "-i", "pipe:0"]);
    cmd.args(["-c:a", "aac", "-b:a", if channels == 2 { "192k" } else { "128k" }, "-movflags", "+faststart", "-f", "mp4"]);
    cmd.arg(&part);
    cmd.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped());
    let mut child = cmd.spawn().context("could not start FFmpeg")?;
    let mut stdin = child.stdin.take().unwrap();
    // Drain stderr concurrently so FFmpeg never blocks on a full pipe while we feed stdin.
    let stderr_handle = child.stderr.take().map(|mut err| {
        std::thread::spawn(move || {
            let mut s = String::new();
            let _ = err.read_to_string(&mut s);
            s
        })
    });
    let mut bytes = Vec::new();
    let rendered = render(dir, |block| {
        bytes.clear();
        for s in block {
            bytes.extend_from_slice(&s.to_le_bytes());
        }
        stdin.write_all(&bytes).context("FFmpeg stopped reading")
    });
    drop(stdin);
    if rendered.is_err() {
        let _ = child.kill();
    }
    let status = child.wait();
    let stderr = stderr_handle.and_then(|h| h.join().ok()).unwrap_or_default();
    let rendered = match rendered {
        Ok(r) => r,
        Err(e) => {
            let _ = fs::remove_file(&part);
            return Err(e);
        }
    };
    let status = match status {
        Ok(s) => s,
        Err(e) => {
            let _ = fs::remove_file(&part);
            return Err(e.into());
        }
    };
    if !status.success() {
        let _ = fs::remove_file(&part);
        bail!("FFmpeg failed: {}", stderr.lines().last().unwrap_or(""));
    }
    fs::rename(&part, out)?;
    Ok(rendered)
}

/// Recording folders under `root` that were never turned into an interview (the app closed or
/// crashed while recording, or before the recording was finished).
pub fn leftovers(root: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.join(META).is_file())
        .collect();
    out.sort();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Plays the chime on the default output and records it: run by hand on a computer with sound
    /// (`cargo test -p pt-core --lib chime_is_heard -- --ignored`).
    /// Also checks that the captured chime is not doubled by a virtual audio router (e.g. eqMac)
    /// into a ~20-50 ms comb-filter echo.
    #[test]
    #[ignore = "plays a sound and needs audio devices"]
    fn the_chime_is_heard_on_the_computers_sound_track() {
        let dir = std::env::temp_dir().join(format!("pt-chime-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let recorder = Recorder::start(&dir, Options { system: true, include_self: true, ..Options::default() }).unwrap();
        recorder.status(); // reset the peaks
        play_chime(None, 2.0).unwrap();
        let system = recorder.status().tracks.into_iter().find(|t| t.track == Track::System).unwrap();
        recorder.stop().unwrap();
        let mut rendered_pcm = Vec::new();
        let rendered = render(&dir, |b| {
            rendered_pcm.extend_from_slice(b);
            Ok(())
        })
        .unwrap();
        let _ = fs::remove_dir_all(&dir);
        assert!(system.level > 0.01, "the chime was not heard: level {}", system.level);
        assert_eq!(rendered.channels, 2);
        // The chime has max amplitude 0.15; double-capture through an EQ/router sums two copies
        // to ~0.23-0.30 and bleeds into the 100 ms silent pauses between notes.
        let right: Vec<f32> = rendered_pcm.iter().skip(1).step_by(2).map(|&s| s as f32 / 32768.0).collect();
        let peak = right.iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!(peak <= 0.20, "chime peak {peak:.4} suggests double-capture (expected <= 0.20)");
    }

    /// Starts a live recording, switches the microphone mid-run, stops it and renders the segments.
    #[test]
    #[ignore = "needs an audio input device"]
    fn switching_microphone_writes_a_second_segment() {
        let dir = std::env::temp_dir().join(format!("pt-switch-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let recorder = Recorder::start(&dir, Options { system: false, ..Options::default() }).unwrap();
        std::thread::sleep(Duration::from_millis(600));
        recorder.switch_microphone(None).unwrap();
        std::thread::sleep(Duration::from_millis(600));
        let status = recorder.status();
        let mic = status.tracks.into_iter().find(|t| t.track == Track::Microphone).unwrap();
        assert_eq!(mic.last_switch.as_ref().map(|s| s.reason), Some(SwitchReason::Manual));
        recorder.stop().unwrap();
        let meta = read_meta(&dir).unwrap();
        assert_eq!(meta.tracks[0].segments.len(), 2);
        let mut out = Vec::new();
        let rendered = render(&dir, |b| {
            out.extend_from_slice(b);
            Ok(())
        })
        .unwrap();
        assert_eq!(rendered.channels, 1);
        assert!(rendered.seconds > 0.9, "rendered seconds: {}", rendered.seconds);
        let _ = fs::remove_dir_all(&dir);
    }

    /// Reopens the microphone while the global system-audio tap is already running and silent
    /// (catches the macOS Core Audio `tapautostart` 0x3C deadlock), then verifies the chime is
    /// still captured and both tracks render cleanly.
    #[test]
    #[ignore = "plays a sound and needs audio devices"]
    fn switching_microphone_while_system_tap_is_silent_does_not_stall() {
        let dir = std::env::temp_dir().join(format!("pt-switch-sys-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let recorder = Recorder::start(&dir, Options { system: true, include_self: true, ..Options::default() }).unwrap();
        std::thread::sleep(Duration::from_millis(500));
        recorder.switch_microphone(None).unwrap();
        std::thread::sleep(Duration::from_millis(500));
        recorder.status(); // reset peaks before playing the chime
        play_chime(None, 1.5).unwrap();
        let status = recorder.status();
        let mic = status.tracks.iter().find(|t| t.track == Track::Microphone).unwrap();
        let sys = status.tracks.iter().find(|t| t.track == Track::System).unwrap();
        assert_eq!(mic.last_switch.as_ref().map(|s| s.reason), Some(SwitchReason::Manual));
        assert!(mic.seconds > 1.0, "mic stalled after switch: {} s", mic.seconds);
        assert!(sys.level > 0.01, "chime not heard after mic switch: level {}", sys.level);
        recorder.stop().unwrap();
        let meta = read_meta(&dir).unwrap();
        assert_eq!(meta.tracks[0].segments.len(), 2);
        let rendered = render(&dir, |_| Ok(())).unwrap();
        assert_eq!(rendered.channels, 2);
        assert!(rendered.seconds > 2.0, "rendered seconds: {}", rendered.seconds);
        let _ = fs::remove_dir_all(&dir);
    }

    /// Verifies on Windows that:
    /// 1. Audio played to a non-default virtual cable (e.g. VB-Audio Virtual Cable `CABLE Input`,
    ///    as used by OBS virtual mic chains) does NOT leak into the computer-sound track.
    /// 2. Audio played to the default `eConsole` output IS captured cleanly (no double-capture).
    /// 3. If `eCommunications` is a distinct active device (e.g. Bluetooth Hands-Free or a USB
    ///    headset), audio played to `eCommunications` IS ALSO captured cleanly.
    #[cfg(windows)]
    #[test]
    #[ignore = "plays a sound and needs audio devices"]
    fn virtual_cable_output_is_not_captured_on_system_track() {
        let all_out = outputs();
        let Some(cable) = all_out
            .iter()
            .find(|d| !d.is_default && d.transport == DeviceTransport::Virtual && d.name.to_ascii_lowercase().contains("cable input"))
            .cloned()
        else {
            eprintln!("no non-default VB-Audio CABLE Input found; skipping");
            return;
        };
        let comm_dev = windows::communications_output_id().and_then(|raw_id| {
            let host = cpal::default_host();
            let d = host.output_devices().ok()?.find(|d| d.id().is_ok_and(|i| i.id() == raw_id))?;
            let (id, name) = describe(&d)?;
            let is_default = all_out.iter().any(|o| o.id == id && o.is_default);
            (!is_default).then_some((id, name))
        });

        let dir = std::env::temp_dir().join(format!("pt-vcable-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let recorder = Recorder::start(&dir, Options { system: true, include_self: true, ..Options::default() }).unwrap();
        recorder.status();

        // 1. Play directly into CABLE Input — simulates OBS sending the microphone to VB-Cable.
        play_chime(Some(&cable.id), 1.0).unwrap();
        let sys_after_cable = recorder.status().tracks.into_iter().find(|t| t.track == Track::System).unwrap();

        // 2. Play to the real default eConsole output — MUST be captured cleanly.
        play_chime(None, 1.0).unwrap();
        let sys_after_console = recorder.status().tracks.into_iter().find(|t| t.track == Track::System).unwrap();

        // 3. If eCommunications is a distinct output, play there too — MUST ALSO be captured.
        let comm_level = comm_dev.as_ref().map(|(id, name)| {
            play_chime(Some(id), 1.0).unwrap();
            let lv = recorder.status().tracks.into_iter().find(|t| t.track == Track::System).unwrap().level;
            eprintln!("eCommunications ({name}) chime peak: {lv:.4}");
            lv
        });

        eprintln!(
            "system device='{}' | CABLE Input peak={:.6} | eConsole peak={:.4}",
            sys_after_console.device, sys_after_cable.level, sys_after_console.level
        );

        recorder.stop().unwrap();
        let rendered = render(&dir, |_| Ok(())).unwrap();
        let _ = fs::remove_dir_all(&dir);

        assert!(
            sys_after_cable.level < 0.001,
            "virtual cable audio leaked into system track: level {} (recording device: {})",
            sys_after_cable.level,
            sys_after_cable.device
        );
        assert!(
            sys_after_console.level > 0.05 && sys_after_console.level <= 0.20,
            "default output chime level out of expected range: {} (recording device: {})",
            sys_after_console.level,
            sys_after_console.device
        );
        if let Some(lv) = comm_level {
            assert!(lv > 0.05 && lv <= 0.20, "eCommunications chime level out of expected range: {lv}");
        }
        assert_eq!(rendered.channels, 2);
    }

    #[test]
    fn free_disk_bytes_reports_space_for_temp_dir() {
        let space = free_disk_bytes(&std::env::temp_dir());
        assert!(space.is_some_and(|b| b > 0), "expected positive free space, got {space:?}");
        // Non-existent child walks up to an existing parent.
        let missing = std::env::temp_dir().join("pt-does-not-exist-subdir/nested");
        assert!(free_disk_bytes(&missing).is_some_and(|b| b > 0));
    }

    #[test]
    fn the_test_chime_alternates_two_soft_notes_with_pauses() {
        let rate = 48_000.0;
        let note = |from: f32, to: f32| (((from * rate) as u32)..((to * rate) as u32)).map(|n| chime_sample(n as f32 / rate)).collect::<Vec<_>>();
        let peak = |s: &[f32]| s.iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!(peak(&note(0.0, 0.4)) > 0.1 && peak(&note(0.0, 0.4)) <= 0.15);
        assert!(chime_sample(0.0).abs() < 1e-6);
        assert_eq!(peak(&note(0.41, 0.49)), 0.0);
        let crossings = |s: &[f32]| s.windows(2).filter(|w| (w[0] < 0.0) != (w[1] < 0.0)).count();
        assert!(crossings(&note(0.6, 0.8)) > crossings(&note(0.1, 0.3)));
    }

    fn arrivals(seconds: f64, true_rate: f64, block: u64, latency: f64, jitter: f64) -> Vec<Arrival> {
        let mut out = Vec::new();
        let mut start = 0u64;
        let mut seed = 12345u64;
        while (start as f64) / true_rate < seconds {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            let r = (seed >> 33) as f64 / (1u64 << 31) as f64;
            let recorded = (start + block) as f64 / true_rate;
            out.push(Arrival { wall: recorded + latency + jitter * r, start, frames: block });
            start += block;
        }
        out
    }

    fn wall_of(runs: &[Run], frame: f64) -> Option<f64> {
        for r in runs {
            for w in r.knots.windows(2) {
                let ((f0, w0), (f1, w1)) = (w[0], w[1]);
                if frame >= f0 && frame <= f1 {
                    return Some(w0 + (frame - f0) * (w1 - w0) / (f1 - f0));
                }
            }
        }
        None
    }

    #[test]
    fn a_steady_track_maps_to_the_clock() {
        let rate = 48_000.0;
        let runs = time_map(&arrivals(60.0, rate, 480, 0.02, 0.008), rate);
        assert_eq!(runs.len(), 1);
        for s in [0.5, 10.0, 30.0, 59.0] {
            let wall = wall_of(&runs, s * rate).unwrap();
            assert!((wall - (s + 0.02)).abs() < 0.003, "{s}: {wall}");
        }
    }

    #[test]
    fn clock_drift_is_followed() {
        let rate = 48_000.0;
        let true_rate = rate * 1.000_15;
        let runs = time_map(&arrivals(600.0, true_rate, 480, 0.01, 0.005), rate);
        assert_eq!(runs.len(), 1);
        let frame = 599.0 * true_rate;
        let wall = wall_of(&runs, frame).unwrap();
        assert!((wall - (599.0 + 0.01)).abs() < 0.004, "{wall}");
    }

    #[test]
    fn a_late_buffer_is_not_a_gap() {
        let rate = 48_000.0;
        let mut a = arrivals(20.0, rate, 480, 0.01, 0.0);
        for x in a.iter_mut().filter(|x| x.wall > 10.0 && x.wall < 10.8) {
            x.wall = 10.8;
        }
        let runs = time_map(&a, rate);
        assert_eq!(runs.len(), 1);
        let wall = wall_of(&runs, 10.4 * rate).unwrap();
        assert!((wall - 10.41).abs() < 0.003, "{wall}");
    }

    #[test]
    fn silence_without_buffers_is_put_back() {
        let rate = 44_100.0;
        let mut a = Vec::new();
        let mut start = 0u64;
        for (from, to) in [(0.0, 5.0), (12.0, 20.0)] {
            let mut t: f64 = from;
            while t < to {
                a.push(Arrival { wall: t + 0.01 + 441.0 / rate, start, frames: 441 });
                start += 441;
                t += 441.0 / rate;
            }
        }
        let runs = time_map(&a, rate);
        assert_eq!(runs.len(), 2);
        assert!((runs[0].end() - 5.01).abs() < 0.02, "{}", runs[0].end());
        assert!((runs[1].start() - 12.01).abs() < 0.003, "{}", runs[1].start());
        let frame = 5.0 * rate + 3.0 * rate;
        let wall = wall_of(&runs, frame).unwrap();
        assert!((wall - 15.01).abs() < 0.02, "{wall}");
    }

    fn write_synth_segment(dir: &Path, stem: &str, rate: f64, spans: &[(f64, f64)], clicks: &[f64]) {
        let mut pcm = Vec::new();
        let mut times = String::new();
        let mut start = 0u64;
        let block = (rate / 100.0).round() as u64;
        for &(from, to) in spans {
            let mut i = (from * rate).round() as u64;
            let end_i = (to * rate).round() as u64;
            while i < end_i {
                let n = block.min(end_i - i);
                for k in i..i + n {
                    let t = k as f64 / rate;
                    let at_click = clicks.iter().any(|&c| (t - c).abs() < 0.55 / rate);
                    pcm.extend_from_slice(&(if at_click { 30000i16 } else { 0 }).to_le_bytes());
                }
                times.push_str(&format!("{:.6} {} {}\n", (i + n) as f64 / rate + 0.012, start, n));
                start += n;
                i += n;
            }
        }
        fs::write(dir.join(format!("{stem}.pcm")), pcm).unwrap();
        fs::write(dir.join(format!("{stem}.times")), times).unwrap();
    }

    #[test]
    fn render_lines_the_tracks_up() {
        let dir = std::env::temp_dir().join(format!("pt-rec-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        write_synth_segment(&dir, "microphone", 48_000.0, &[(0.0, 20.0)], &[3.0]);
        write_synth_segment(&dir, "system", 44_100.0, &[(0.0, 4.0), (9.0, 20.0)], &[13.5]);
        // Legacy metadata (empty `segments`): must still render cleanly.
        let meta = Meta {
            started_ms: 0,
            tracks: vec![
                TrackMeta { track: Track::Microphone, device: "mic".into(), rate: 48_000, segments: Vec::new() },
                TrackMeta { track: Track::System, device: "out".into(), rate: 44_100, segments: Vec::new() },
            ],
            stopped: true,
            context: serde_json::Value::Null,
        };
        write_json(&dir.join(META), &meta).unwrap();

        let mut out = Vec::new();
        let r = render(&dir, |b| {
            out.extend_from_slice(b);
            Ok(())
        })
        .unwrap();
        assert_eq!(r.channels, 2);
        assert!((r.seconds - 20.012).abs() < 0.02, "{}", r.seconds);
        assert!(r.channel_peaks[0] > 0.8 && r.channel_peaks[1] > 0.8);
        let loudest = |ch: usize| -> f64 {
            let (i, _) = out.iter().skip(ch).step_by(2).enumerate().max_by_key(|(_, s)| s.unsigned_abs()).unwrap();
            i as f64 / OUTPUT_RATE as f64
        };
        assert!((loudest(0) - 3.012).abs() < 0.002, "{}", loudest(0));
        assert!((loudest(1) - 13.512).abs() < 0.002, "{}", loudest(1));
        let gap = &out[(6 * OUTPUT_RATE as usize) * 2..(8 * OUTPUT_RATE as usize) * 2];
        assert!(gap.iter().skip(1).step_by(2).all(|&s| s == 0));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn multi_segment_track_with_rate_change_lines_up() {
        // Simulates starting on laptop mic (48 kHz), switching to Bluetooth HFP (16 kHz) at 4 s,
        // and falling back to laptop mic (44.1 kHz) at 9 s, while system audio stays quiet.
        let dir = std::env::temp_dir().join(format!("pt-rec-seg-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        write_synth_segment(&dir, "microphone_001", 48_000.0, &[(0.0, 3.8)], &[2.0]);
        write_synth_segment(&dir, "microphone_002", 16_000.0, &[(4.1, 8.7)], &[6.5]);
        write_synth_segment(&dir, "microphone_003", 44_100.0, &[(9.0, 12.5)], &[11.0]);
        write_synth_segment(&dir, "system_001", 48_000.0, &[(0.0, 12.5)], &[]);
        let meta = Meta {
            started_ms: 0,
            tracks: vec![
                TrackMeta {
                    track: Track::Microphone,
                    device: "MacBook Mic".into(),
                    rate: 48_000,
                    segments: vec![
                        SegmentMeta { stem: "microphone_001".into(), device: "MacBook Mic".into(), rate: 48_000 },
                        SegmentMeta { stem: "microphone_002".into(), device: "Nothing Ear 3a".into(), rate: 16_000 },
                        SegmentMeta { stem: "microphone_003".into(), device: "MacBook Mic".into(), rate: 44_100 },
                    ],
                },
                TrackMeta {
                    track: Track::System,
                    device: "Speakers".into(),
                    rate: 48_000,
                    segments: vec![SegmentMeta { stem: "system_001".into(), device: "Speakers".into(), rate: 48_000 }],
                },
            ],
            stopped: true,
            context: serde_json::Value::Null,
        };
        write_json(&dir.join(META), &meta).unwrap();

        let mut out = Vec::new();
        let r = render(&dir, |b| {
            out.extend_from_slice(b);
            Ok(())
        })
        .unwrap();
        assert_eq!(r.channels, 2);
        assert!(r.channel_peaks[0] > 0.7);
        assert!(r.channel_peaks[1] < 0.0001, "expected silent system channel, got {}", r.channel_peaks[1]);

        let peak_in = |from: f64, to: f64| -> f64 {
            let lo = (from * OUTPUT_RATE as f64) as usize;
            let hi = (to * OUTPUT_RATE as f64) as usize;
            let (idx, _) = out[lo * 2..hi * 2]
                .iter()
                .step_by(2)
                .enumerate()
                .max_by_key(|(_, s)| s.unsigned_abs())
                .unwrap();
            (lo + idx) as f64 / OUTPUT_RATE as f64
        };
        assert!((peak_in(1.0, 3.0) - 2.012).abs() < 0.003);
        assert!((peak_in(5.5, 7.5) - 6.512).abs() < 0.003);
        assert!((peak_in(10.0, 12.0) - 11.012).abs() < 0.003);
        // Switch gap between 3.85 s and 4.05 s is silent.
        let gap = &out[(3.88 * OUTPUT_RATE as f64) as usize * 2..(4.05 * OUTPUT_RATE as f64) as usize * 2];
        assert!(gap.iter().step_by(2).all(|&s| s == 0));

        let _ = fs::remove_dir_all(&dir);
    }

    /// `recording.json` could not be written when the second microphone was opened.
    #[test]
    fn a_segment_missing_from_the_metadata_is_rendered_too() {
        let dir = std::env::temp_dir().join(format!("pt-rec-unlisted-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        write_synth_segment(&dir, "microphone_001", 48_000.0, &[(0.0, 4.0)], &[2.0]);
        write_synth_segment(&dir, "microphone_002", 16_000.0, &[(4.2, 12.0)], &[9.0]);
        write_synth_segment(&dir, "microphone_003", 44_100.0, &[(12.3, 20.0)], &[15.0]);
        let first = SegmentMeta { stem: "microphone_001".into(), device: "Mic".into(), rate: 48_000 };
        let track = TrackMeta { track: Track::Microphone, device: "Mic".into(), rate: 48_000, segments: vec![first] };
        write_json(&dir.join(META), &Meta { started_ms: 0, tracks: vec![track], stopped: false, context: serde_json::Value::Null }).unwrap();
        let mut out = Vec::new();
        let r = render(&dir, |b| {
            out.extend_from_slice(b);
            Ok(())
        })
        .unwrap();
        let _ = fs::remove_dir_all(&dir);
        assert!((r.seconds - 20.0).abs() < 0.05, "only {} s of 20 s", r.seconds);
        let loudest = |from: usize, to: usize| {
            let rate = OUTPUT_RATE as usize;
            (from * rate..to * rate).max_by_key(|&i| out[i].unsigned_abs()).unwrap() as f64 / rate as f64
        };
        assert!((loudest(5, 11) - 9.012).abs() < 0.003, "{}", loudest(5, 11));
        assert!((loudest(13, 19) - 15.012).abs() < 0.003, "{}", loudest(13, 19));
    }

    #[test]
    fn the_sample_rate_follows_from_the_arrival_times() {
        for rate in [8_000u32, 16_000, 24_000, 44_100, 48_000] {
            assert_eq!(guess_rate(&arrivals(30.0, rate as f64 * 1.000_1, rate as u64 / 100, 0.02, 0.03)), Some(rate));
        }
        assert_eq!(guess_rate(&arrivals(0.7, 48_000.0, 480, 0.02, 0.01)), Some(48_000));
        assert_eq!(guess_rate(&arrivals(0.2, 48_000.0, 480, 0.02, 0.01)), None);
        assert_eq!(guess_rate(&[]), None);
    }

    /// The disk was full for a while: nothing may be lost, and the message must go away.
    #[test]
    fn a_recording_goes_on_after_the_disk_was_full() {
        #[derive(Clone, Default)]
        struct Disk(Arc<Mutex<(Vec<u8>, bool)>>);
        impl Grow for Disk {
            fn append(&mut self, bytes: &[u8]) -> std::io::Result<()> {
                let mut disk = self.0.lock().unwrap();
                if disk.1 {
                    return Err(std::io::ErrorKind::StorageFull.into());
                }
                disk.0.extend_from_slice(bytes);
                Ok(())
            }
        }
        let (pcm, times) = (Disk::default(), Disk::default());
        let shared = Arc::new(Shared::new(Track::Microphone, String::new(), String::new(), None, DeviceTransport::Other, 48_000));
        let (tx, rx) = mpsc::channel::<Chunk>();
        let writer = {
            let (pcm, times, shared) = (pcm.clone(), times.clone(), shared.clone());
            std::thread::spawn(move || write_segment(rx, pcm, times, &shared, Duration::ZERO))
        };
        let problem = |want: bool| {
            let t = Instant::now();
            while shared.info.lock().unwrap().problem.is_some() != want {
                assert!(t.elapsed() < Duration::from_secs(5), "problem shown: {}", !want);
                std::thread::sleep(Duration::from_millis(1));
            }
        };
        let say = |i: i16| tx.send(Chunk { wall: i as f64 * 0.01, samples: vec![i; 480] }).unwrap();
        (0..10).for_each(say);
        pcm.0.lock().unwrap().1 = true;
        (10..20).for_each(say);
        problem(true);
        pcm.0.lock().unwrap().1 = false;
        (20..30).for_each(say);
        problem(false);
        drop(tx);
        writer.join().unwrap();
        let written: Vec<i16> = pcm.0.lock().unwrap().0.chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])).collect();
        assert_eq!(written, (0..30).flat_map(|i| vec![i; 480]).collect::<Vec<i16>>());
        let lines = String::from_utf8(times.0.lock().unwrap().0.clone()).unwrap();
        assert_eq!((lines.lines().count(), lines.lines().last()), (30, Some("0.290000 13920 480")));
    }

    /// Windows, with music on the speakers and the call on a headset: packets of 10 ms from both,
    /// half a packet apart, looked at every 15.6 ms (the usual timer).
    #[test]
    fn two_outputs_playing_at_once_stay_whole_and_in_time() {
        let (mut mixer, mut out, mut all) = (Mixer::new(2), Vec::new(), Vec::new());
        let mut packets = [0usize; 2];
        let seconds = 60.0;
        let mut wall = 0f64;
        while wall < seconds {
            wall += 0.0156;
            for (k, phase) in [0.0, 0.005].into_iter().enumerate() {
                let have = ((wall - phase) / 0.01).max(0.0) as usize;
                mixer.push(k, &vec![[0.25, 0.5][k]; 480 * (have - packets[k])], wall);
                packets[k] = have;
            }
            mixer.mix(wall, &mut out);
            all.extend_from_slice(&out);
        }
        let expected = seconds * OUTPUT_RATE as f64;
        assert!((all.len() as f64 - expected).abs() < 0.05 * OUTPUT_RATE as f64, "{} instead of {expected} samples", all.len());
        assert!(all[4_800..].iter().all(|v| *v == 0.75), "a voice was interrupted");
        // One of them stops: the other goes on, and a single output is passed on as it comes.
        mixer.push(1, &[0.5; 480], wall + 0.1);
        mixer.mix(wall + 0.1, &mut out);
        assert!(out.len() >= 480 && mixer.playing(wall + 0.1) && !mixer.playing(wall + 0.2));
    }

    #[test]
    fn an_output_that_cannot_be_opened_is_told_from_another_output() {
        assert!(only_missing("speakers", "speakers|headset"));
        assert!(!only_missing("speakers", "headset"));
        assert!(!only_missing("speakers|headset", "speakers"));
        assert!(!only_missing("speakers", "speakers"));
    }

    #[test]
    fn a_segment_is_written_to_disk() {
        let dir = std::env::temp_dir().join(format!("pt-rec-write-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let shared = Arc::new(Shared::new(Track::Microphone, String::new(), String::new(), None, DeviceTransport::Other, 48_000));
        let (tx, rx) = mpsc::channel::<Chunk>();
        let writer = spawn_writer(&dir, "microphone_001", rx, shared).unwrap();
        for i in 0..5 {
            tx.send(Chunk { wall: 0.01 * (i + 1) as f64, samples: vec![i; 480] }).unwrap();
        }
        drop(tx);
        writer.join().unwrap();
        assert_eq!(fs::metadata(dir.join("microphone_001.pcm")).unwrap().len(), 5 * 960);
        let arrivals = read_arrivals(&dir.join("microphone_001.times")).unwrap();
        assert_eq!((arrivals.len(), arrivals[4]), (5, Arrival { wall: 0.05, start: 1_920, frames: 480 }));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_half_written_line_is_ignored() {
        let dir = std::env::temp_dir().join(format!("pt-rec-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("x.times");
        fs::write(&path, "0.010000 0 480\n0.020000 480 480\n0.0300").unwrap();
        assert_eq!(read_arrivals(&path).unwrap().len(), 2);
        let _ = fs::remove_dir_all(&dir);
    }
}
