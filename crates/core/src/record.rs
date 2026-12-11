//! Recording an online interview (Teams, Zoom, Meet) on this computer.
//!
//! The microphone and the computer's sound output are recorded as two separate tracks: the
//! person at this computer on one, everyone on the call on the other. Who said what then follows
//! from the track, as with a microphone per speaker, without guessing from voices.
//!
//! While recording, each track goes to its own file in the recording folder: 16-bit mono at the
//! device's own rate, and a line per audio buffer saying when it arrived. Nothing waits in
//! memory, so a recording that is cut short (the app closes, the computer crashes) is still
//! there. [`render`] then lines the tracks up by those arrival times into one stream:
//! - the two devices have their own clocks, which drift apart by up to a few tenths of a second
//!   an hour;
//! - on Windows the computer's sound stops arriving while nothing plays, so those silences have
//!   to be put back where they were.
//!
//! The computer's sound is recorded with a Core Audio tap on macOS 14.6 and newer, and with
//! WASAPI loopback on Windows.

use crate::fsutil::{f32_to_i16, now_ms, read_json, write_json};
use anyhow::{bail, Context, Result};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, SizedSample};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// Sample rate of the finished recording.
pub const OUTPUT_RATE: u32 = 48_000;

/// A track of a recording, in the order of the finished file: left is the person at this
/// computer, right is everyone on the call.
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
    /// Device name, for the record.
    pub device: String,
    /// The device's sample rate: the rate of the track's file.
    pub rate: u32,
}

const META: &str = "recording.json";

pub fn read_meta(dir: &Path) -> Result<Meta> {
    read_json(&dir.join(META))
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

fn describe(device: &cpal::Device) -> Option<(String, String)> {
    let id = device.id().ok()?.to_string();
    let name = device.description().ok().map(|d| d.name().to_string()).unwrap_or_else(|| id.clone());
    Some((id, name))
}

fn list(devices: impl Iterator<Item = cpal::Device>, default: Option<cpal::Device>) -> Vec<Device> {
    let default_id = default.as_ref().and_then(describe).map(|(id, _)| id);
    let mut out: Vec<Device> = devices
        .filter_map(|d| describe(&d))
        .map(|(id, name)| Device { is_default: default_id.as_deref() == Some(id.as_str()), id, name })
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
/// default) and returns when it is done. The recording test plays it on the device whose sound
/// it records, so the computer's-sound track has something to hear also when that is not the
/// default device (Bluetooth earbuds next to the laptop's speakers, for instance).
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
    /// Microphone id; `None` = the system's default.
    pub microphone: Option<String>,
    /// Also record the computer's sound.
    pub system: bool,
    /// Output device whose sound to record; `None` = the system's default.
    pub output: Option<String>,
    pub context: serde_json::Value,
}

/// State one track shares between its audio callback, its writer and the app.
struct Shared {
    track: Track,
    /// The rate of the track's file: the device's rate when the recording started. A stream
    /// opened again at another rate is converted to it.
    rate: u32,
    /// Set when the stream stopped delivering (its device changed rate or went away); the
    /// recorder then opens it again.
    stream_stopped: AtomicBool,
    /// The device this track records, and the system's default device of its kind when the
    /// recording started: together they tell the app that the sound went elsewhere (a headset
    /// connected halfway through an interview).
    device_id: String,
    device_name: String,
    default_at_start: Option<String>,
    /// Loudest sample since the last [`Recorder::status`], as f32 bits (non-negative floats
    /// order like their bits).
    peak: AtomicU32,
    frames: AtomicU64,
    problem: Mutex<Option<String>>,
}

struct Chunk {
    /// Seconds since the start of the recording when the buffer arrived.
    wall: f64,
    samples: Vec<i16>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackStatus {
    pub track: Track,
    /// Loudest sample since the previous status, 0 to 1.
    pub level: f32,
    /// Seconds of audio received.
    pub seconds: f64,
    /// A device that stopped or a file that could not be written.
    pub problem: Option<String>,
    /// Id and name of the device this track records.
    pub device_id: String,
    pub device: String,
    /// Id of the system's default device of this kind when the recording started.
    pub default_at_start: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub seconds: f64,
    pub tracks: Vec<TrackStatus>,
}

/// A running recording. Stop it with [`Recorder::stop`]; dropping it stops it too.
pub struct Recorder {
    dir: PathBuf,
    started: Instant,
    shared: Vec<Arc<Shared>>,
    stop: Option<mpsc::Sender<()>>,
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
        type Ready = Result<(Instant, u64, Vec<(Arc<Shared>, TrackMeta)>)>;
        let (ready_tx, ready_rx) = mpsc::channel::<Ready>();
        let (stop_tx, stop_rx) = mpsc::channel::<()>();
        let folder = dir.to_path_buf();
        let context = opts.context.clone();
        // The streams live on a thread of their own: they are not `Send` on every system.
        let thread = std::thread::Builder::new().name("recorder".into()).spawn(move || {
            let mut writers = Vec::new();
            match open_streams(&folder, &opts, &started_cell, &mut writers) {
                Ok((mut live, started, started_ms, tracks)) => {
                    let _ = ready_tx.send(Ok((started, started_ms, tracks)));
                    // Until stopped: open a stream again that stopped (see Live).
                    while let Err(mpsc::RecvTimeoutError::Timeout) = stop_rx.recv_timeout(Duration::from_millis(250)) {
                        live.iter_mut().for_each(Live::revive);
                    }
                    drop(live);
                }
                Err(e) => {
                    let _ = ready_tx.send(Err(e));
                }
            }
            // Dropping the streams dropped the senders, so the writers finish what they have.
            for w in writers {
                let _ = w.join();
            }
        })?;
        let (started, started_ms, tracks) = match ready_rx.recv() {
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
        let meta = Meta { started_ms, tracks: tracks.iter().map(|(_, m)| m.clone()).collect(), stopped: false, context };
        let recorder = Recorder {
            dir: dir.to_path_buf(),
            started,
            shared: tracks.into_iter().map(|(s, _)| s).collect(),
            stop: Some(stop_tx),
            thread: Some(thread),
        };
        if let Err(e) = write_json(&dir.join(META), &meta) {
            drop(recorder);
            let _ = fs::remove_dir_all(dir);
            return Err(e);
        }
        Ok(recorder)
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
                .map(|s| TrackStatus {
                    track: s.track,
                    level: f32::from_bits(s.peak.swap(0, Ordering::Relaxed)).min(1.0),
                    seconds: s.frames.load(Ordering::Relaxed) as f64 / s.rate as f64,
                    problem: s.problem.lock().unwrap().clone(),
                    device_id: s.device_id.clone(),
                    device: s.device_name.clone(),
                    default_at_start: s.default_at_start.clone(),
                })
                .collect(),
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
        if let Some(stop) = self.stop.take() {
            let _ = stop.send(());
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

type Streams = (Vec<Live>, Instant, u64, Vec<(Arc<Shared>, TrackMeta)>);

fn open_streams(dir: &Path, opts: &Options, started: &Arc<OnceLock<Instant>>, writers: &mut Vec<JoinHandle<()>>) -> Result<Streams> {
    let host = cpal::default_host();
    let mut live = Vec::new();
    let mut tracks = Vec::new();

    let mic = match &opts.microphone {
        Some(id) => host.input_devices().ok().and_then(|d| find(d, id)),
        None => None,
    }
    .or_else(|| host.default_input_device())
    .context("no microphone found")?;
    let default_mic = host.default_input_device().as_ref().and_then(describe).map(|(id, _)| id);
    let (track, meta) = open_track(&mic, Track::Microphone, default_mic, dir, started.clone(), writers).context("could not record from the microphone")?;
    tracks.push((track.shared.clone(), meta));
    live.push(track);

    if opts.system {
        let out = output_device(&host, opts.output.as_deref())?;
        let default_out = host.default_output_device().as_ref().and_then(describe).map(|(id, _)| id);
        let (track, meta) = open_track(&out, Track::System, default_out, dir, started.clone(), writers).context("could not record the computer's sound")?;
        tracks.push((track.shared.clone(), meta));
        live.push(track);
    }
    // Start the clock only after device opening / OS permission prompts finish, so waiting for
    // permission does not prepend dead silence to the recording.
    let t0 = *started.get_or_init(Instant::now);
    let t0_ms = now_ms();
    for l in &live {
        if let Some(stream) = &l.stream {
            stream.play().context("could not start recording")?;
        }
    }
    Ok((live, t0, t0_ms, tracks))
}

/// A track's stream, opened again when it stops. A Bluetooth headset switches to its
/// hands-free profile, at another sample rate, when a call (or this recording) opens its
/// microphone, and back when that closes; the stream on it then stops ("device sample rate
/// changed"). A device that went away and came back stops it too. The track's file keeps its
/// rate and the gap is silence in the finished recording.
struct Live {
    shared: Arc<Shared>,
    tx: mpsc::Sender<Chunk>,
    started: Arc<OnceLock<Instant>>,
    stream: Option<cpal::Stream>,
    tried: Instant,
}

impl Live {
    /// Opens a stopped stream again, at most once a second.
    fn revive(&mut self) {
        if !self.shared.stream_stopped.load(Ordering::Relaxed) || self.tried.elapsed() < Duration::from_secs(1) {
            return;
        }
        self.tried = Instant::now();
        // The old stream first: on macOS it holds a tap on the device.
        self.stream = None;
        let host = cpal::default_host();
        let devices = match self.shared.track {
            Track::Microphone => host.input_devices(),
            Track::System => host.output_devices(),
        };
        let Some(device) = devices.ok().and_then(|d| find(d, &self.shared.device_id)) else { return };
        match build_stream(&device, &self.shared, &self.tx, &self.started).and_then(|s| s.play().map(|_| s).map_err(Into::into)) {
            Ok(stream) => {
                self.stream = Some(stream);
                self.shared.stream_stopped.store(false, Ordering::Relaxed);
                *self.shared.problem.lock().unwrap_or_else(|p| p.into_inner()) = None;
            }
            Err(e) => *self.shared.problem.lock().unwrap_or_else(|p| p.into_inner()) = Some(format!("{e:#}")),
        }
    }
}

fn open_track(
    device: &cpal::Device,
    track: Track,
    default_at_start: Option<String>,
    dir: &Path,
    started: Arc<OnceLock<Instant>>,
    writers: &mut Vec<JoinHandle<()>>,
) -> Result<(Live, TrackMeta)> {
    let rate = device_config(device, track)?.sample_rate();
    let (device_id, device_name) = describe(device).unwrap_or_default();
    let shared = Arc::new(Shared {
        track,
        rate,
        stream_stopped: AtomicBool::new(false),
        device_id,
        device_name: device_name.clone(),
        default_at_start,
        peak: AtomicU32::new(0),
        frames: AtomicU64::new(0),
        problem: Mutex::new(None),
    });
    let (tx, rx) = mpsc::channel::<Chunk>();
    writers.push(spawn_writer(dir, track, rx, shared.clone())?);
    let stream = build_stream(device, &shared, &tx, &started)?;
    let live = Live { shared, tx, started, stream: Some(stream), tried: Instant::now() };
    Ok((live, TrackMeta { track, device: device_name, rate }))
}

fn device_config(device: &cpal::Device, track: Track) -> Result<cpal::SupportedStreamConfig> {
    // An output device recorded with an input stream is loopback: what it plays.
    Ok(match track {
        Track::Microphone => device.default_input_config()?,
        Track::System => device.default_output_config()?,
    })
}

fn build_stream(device: &cpal::Device, shared: &Arc<Shared>, tx: &mpsc::Sender<Chunk>, started: &Arc<OnceLock<Instant>>) -> Result<cpal::Stream> {
    let config = device_config(device, shared.track)?;
    let channels = config.channels().max(1) as usize;
    let format = config.sample_format();
    let resample = Resample::new(config.sample_rate(), shared.rate);
    let on_error = {
        let shared = shared.clone();
        move |e: cpal::Error| {
            if !matches!(e.kind(), cpal::ErrorKind::Xrun | cpal::ErrorKind::RealtimeDenied) {
                *shared.problem.lock().unwrap_or_else(|p| p.into_inner()) = Some(e.to_string());
                shared.stream_stopped.store(true, Ordering::Relaxed);
            }
        }
    };
    let config: cpal::StreamConfig = config.into();
    let (tx, shared, started) = (tx.clone(), shared.clone(), started.clone());
    Ok(match format {
        cpal::SampleFormat::F32 => device.build_input_stream(config, callback::<f32>(tx, shared, channels, started, resample), on_error, None),
        cpal::SampleFormat::I16 => device.build_input_stream(config, callback::<i16>(tx, shared, channels, started, resample), on_error, None),
        cpal::SampleFormat::I32 => device.build_input_stream(config, callback::<i32>(tx, shared, channels, started, resample), on_error, None),
        cpal::SampleFormat::U16 => device.build_input_stream(config, callback::<u16>(tx, shared, channels, started, resample), on_error, None),
        cpal::SampleFormat::F64 => device.build_input_stream(config, callback::<f64>(tx, shared, channels, started, resample), on_error, None),
        other => bail!("unsupported sample format {other}"),
    }?)
}

/// Converts a stream's samples to the track's file rate, linearly: only needed when a device
/// changed its rate during the recording (Bluetooth: 16 or 24 kHz while a call uses its
/// microphone, 44.1 or 48 kHz otherwise).
struct Resample {
    /// Input samples per output sample; 1 passes everything through.
    step: f64,
    /// Position of the next output sample, where 0 is the last sample of the previous buffer.
    pos: f64,
    prev: f32,
}

impl Resample {
    fn new(from: u32, to: u32) -> Self {
        Resample { step: from as f64 / to.max(1) as f64, pos: 1.0, prev: 0.0 }
    }

    fn push(&mut self, input: &[f32], out: &mut Vec<i16>) {
        if self.step == 1.0 {
            out.extend(input.iter().map(|&v| f32_to_i16(v)));
            return;
        }
        let Some(&last) = input.last() else { return };
        let n = input.len();
        let at = |k: usize| if k == 0 { self.prev } else { input[k - 1] };
        while self.pos <= n as f64 {
            let i = self.pos.floor() as usize;
            let frac = (self.pos - i as f64) as f32;
            let a = at(i);
            let b = if i < n { at(i + 1) } else { a };
            out.push(f32_to_i16(a + (b - a) * frac));
            self.pos += self.step;
        }
        self.pos -= n as f64;
        self.prev = last;
    }
}

/// The audio callback: mix the channels down, note the level and hand the buffer to the writer.
fn callback<T>(
    tx: mpsc::Sender<Chunk>,
    shared: Arc<Shared>,
    channels: usize,
    started: Arc<OnceLock<Instant>>,
    mut resample: Resample,
) -> impl FnMut(&[T], &cpal::InputCallbackInfo) + Send + 'static
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let mut mono = Vec::new();
    move |data: &[T], _| {
        let wall = started.get().map(|t| t.elapsed().as_secs_f64()).unwrap_or(0.0);
        mono.clear();
        let mut peak = 0f32;
        let scale = 1.0 / channels as f32;
        for frame in data.chunks_exact(channels) {
            let v = frame.iter().map(|&x| f32::from_sample_(x)).sum::<f32>() * scale;
            peak = peak.max(v.abs());
            mono.push(v);
        }
        let mut samples = Vec::with_capacity(mono.len());
        resample.push(&mono, &mut samples);
        if samples.is_empty() {
            return;
        }
        shared.peak.fetch_max(peak.to_bits(), Ordering::Relaxed);
        shared.frames.fetch_add(samples.len() as u64, Ordering::Relaxed);
        let _ = tx.send(Chunk { wall, samples });
    }
}

/// Writes a track's samples and arrival times as they come, flushed every second.
fn spawn_writer(dir: &Path, track: Track, rx: mpsc::Receiver<Chunk>, shared: Arc<Shared>) -> Result<JoinHandle<()>> {
    let pcm = File::create(dir.join(format!("{}.pcm", track.stem())))?;
    let times = File::create(dir.join(format!("{}.times", track.stem())))?;
    Ok(std::thread::Builder::new().name(format!("recorder-{}", track.stem())).spawn(move || {
        let mut pcm = BufWriter::with_capacity(1 << 20, pcm);
        let mut times = BufWriter::new(times);
        let mut frame = 0u64;
        let mut flushed = Instant::now();
        let mut bytes = Vec::new();
        let result = (|| -> std::io::Result<()> {
            for chunk in rx {
                bytes.clear();
                for s in &chunk.samples {
                    bytes.extend_from_slice(&s.to_le_bytes());
                }
                pcm.write_all(&bytes)?;
                writeln!(times, "{:.6} {} {}", chunk.wall, frame, chunk.samples.len())?;
                frame += chunk.samples.len() as u64;
                if flushed.elapsed() >= Duration::from_secs(1) {
                    pcm.flush()?;
                    times.flush()?;
                    flushed = Instant::now();
                }
            }
            pcm.flush()?;
            times.flush()
        })();
        if let Err(e) = result {
            *shared.problem.lock().unwrap() = Some(format!("could not write the recording: {e}"));
        }
    })?)
}

// ---------------------------------------------------------------------------------------------
// Lining the tracks up
// ---------------------------------------------------------------------------------------------

/// One audio buffer as the writer noted it.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Arrival {
    /// Seconds since the start of the recording when the buffer arrived.
    wall: f64,
    /// Index of its first sample in the track's file.
    start: u64,
    frames: u64,
}

/// A stretch of a track without interruptions: sample `frame` plays at `wall`, linearly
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

/// A silence in the arrivals longer than this is a gap in the track (on Windows the
/// computer's sound stops while nothing plays) rather than a late buffer.
const GAP: f64 = 0.25;
/// How far a buffer can be held up before it arrives (seconds of audio looked ahead).
const SETTLE: f64 = 2.0;
/// Distance between knots in seconds of audio.
const KNOT: f64 = 1.0;

/// When each sample of a track was recorded, from the arrival times of its buffers.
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
        // Grow the window to the left with i, shrink it on the right to SETTLE seconds.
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
    // The lowest delay within KNOT seconds of audio around a sample.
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

/// Reads a track's samples front to back, keeping a few seconds behind the read position.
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
            // Drop what lies well behind.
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

/// One track placed on the common timeline.
struct Placed {
    runs: Vec<Run>,
    samples: Samples,
    run: usize,
    knot: usize,
}

impl Placed {
    fn end(&self) -> f64 {
        self.runs.last().map(Run::end).unwrap_or(0.0)
    }

    /// The track's sound at `t` seconds; times must come in increasing order.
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

/// The finished recording: microphone left and the computer's sound right, or only the
/// microphone.
pub struct Rendered {
    pub channels: u16,
    pub seconds: f64,
}

/// Line up the tracks of a recording folder and hand them out as interleaved 16-bit samples at
/// [`OUTPUT_RATE`], in blocks of about a second. Works on a recording that was cut short too.
pub fn render(dir: &Path, mut sink: impl FnMut(&[i16]) -> Result<()>) -> Result<Rendered> {
    let meta = read_meta(dir)?;
    let mut placed = Vec::new();
    for t in &meta.tracks {
        let arrivals = read_arrivals(&dir.join(format!("{}.times", t.track.stem())))?;
        let len = arrivals.last().map(|a| a.start + a.frames).unwrap_or(0);
        let pcm = dir.join(format!("{}.pcm", t.track.stem()));
        // Samples the arrival file does not cover yet (cut short between two flushes) are left out.
        if t.rate == 0 {
            bail!("invalid track sample rate (0 Hz)");
        }
        let on_disk = fs::metadata(&pcm).map(|m| m.len() / 2).unwrap_or(0);
        placed.push(Placed {
            runs: time_map(&arrivals, t.rate as f64),
            samples: Samples::open(&pcm, len.min(on_disk))?,
            run: 0,
            knot: 0,
        });
    }
    if placed.is_empty() {
        bail!("the recording has no tracks");
    }
    let seconds = placed.iter().map(Placed::end).fold(0.0, f64::max);
    let total = (seconds * OUTPUT_RATE as f64).ceil() as u64;
    let channels = placed.len();
    let mut block = Vec::with_capacity(OUTPUT_RATE as usize * channels);
    let mut k = 0u64;
    while k < total {
        block.clear();
        let n = (total - k).min(OUTPUT_RATE as u64);
        for i in k..k + n {
            let t = i as f64 / OUTPUT_RATE as f64;
            for p in placed.iter_mut() {
                block.push(f32_to_i16(p.at(t)?));
            }
        }
        sink(&block)?;
        k += n;
    }
    Ok(Rendered { channels: channels as u16, seconds })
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
    fn resampled(from: u32, to: u32, input: &[f32], block: usize) -> Vec<i16> {
        let mut r = Resample::new(from, to);
        let mut out = Vec::new();
        for chunk in input.chunks(block) {
            r.push(chunk, &mut out);
        }
        out
    }

    #[test]
    fn the_same_rate_passes_through() {
        let input: Vec<f32> = (0..1000).map(|i| (i as f32 / 1000.0) - 0.5).collect();
        let out = resampled(48_000, 48_000, &input, 128);
        assert_eq!(out, input.iter().map(|&v| f32_to_i16(v)).collect::<Vec<_>>());
    }

    #[test]
    fn a_headset_in_call_mode_is_converted_to_the_tracks_rate() {
        // One second of a 16 kHz ramp in uneven buffers becomes one second at 48 kHz, smooth over
        // the buffer edges.
        let input: Vec<f32> = (0..16_000).map(|i| i as f32 / 16_000.0 * 0.5).collect();
        let out = resampled(16_000, 48_000, &input, 317);
        assert!((out.len() as i64 - 48_000).abs() <= 3, "{}", out.len());
        let steps: Vec<i32> = out.windows(2).map(|w| w[1] as i32 - w[0] as i32).collect();
        assert!(steps.iter().all(|&d| (0..=2).contains(&d)), "not smooth: {:?}", steps.iter().max());
        // And back down: 48 kHz to 24 kHz halves the samples.
        let down = resampled(48_000, 24_000, &vec![0.25; 4800], 480);
        assert!((down.len() as i64 - 2400).abs() <= 1, "{}", down.len());
        assert!(down.iter().all(|&v| v == f32_to_i16(0.25)));
    }

    #[test]
    #[ignore = "plays a sound and needs audio devices"]
    fn the_chime_is_heard_on_the_computers_sound_track() {
        let dir = std::env::temp_dir().join(format!("pt-chime-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let recorder = Recorder::start(&dir, Options { system: true, ..Options::default() }).unwrap();
        recorder.status(); // reset the peaks
        play_chime(None, 2.0).unwrap();
        let system = recorder.status().tracks.into_iter().find(|t| t.track == Track::System).unwrap();
        drop(recorder);
        let _ = fs::remove_dir_all(&dir);
        assert!(system.level > 0.01, "the chime was not heard: level {}", system.level);
    }

    #[test]
    fn the_test_chime_alternates_two_soft_notes_with_pauses() {
        let rate = 48_000.0;
        let note = |from: f32, to: f32| (((from * rate) as u32)..((to * rate) as u32)).map(|n| chime_sample(n as f32 / rate)).collect::<Vec<_>>();
        let peak = |s: &[f32]| s.iter().fold(0f32, |m, v| m.max(v.abs()));
        // Sounding, soft, without a click at the start, and quiet between the notes.
        assert!(peak(&note(0.0, 0.4)) > 0.1 && peak(&note(0.0, 0.4)) <= 0.15);
        assert!(chime_sample(0.0).abs() < 1e-6);
        assert_eq!(peak(&note(0.41, 0.49)), 0.0);
        // The second note is higher: more zero crossings in the same time.
        let crossings = |s: &[f32]| s.windows(2).filter(|w| (w[0] < 0.0) != (w[1] < 0.0)).count();
        assert!(crossings(&note(0.6, 0.8)) > crossings(&note(0.1, 0.3)));
    }

    /// Buffers of `block` samples recorded at `true_rate` (by the computer's clock), arriving
    /// `latency` seconds later, with a pseudo-random extra delay of up to `jitter` seconds.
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
        // The device runs 150 ppm fast: after ten minutes its count is 90 ms ahead.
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
        // The computer was busy for 0.8 s: those buffers arrive together afterwards.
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
        // Windows loopback: nothing arrives while nothing plays (5 s to 12 s).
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
        // A sample 3 s after the restart plays 15 s in.
        let frame = 5.0 * rate + 3.0 * rate;
        let wall = wall_of(&runs, frame).unwrap();
        assert!((wall - 15.01).abs() < 0.02, "{wall}");
    }

    /// Two tracks at different rates, one with a gap, each with a click at a known moment:
    /// in the rendered file both clicks are where they were recorded.
    #[test]
    fn render_lines_the_tracks_up() {
        let dir = std::env::temp_dir().join(format!("pt-rec-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let write_track = |stem: &str, rate: f64, spans: &[(f64, f64)], click: f64| {
            let mut pcm = Vec::new();
            let mut times = String::new();
            let mut start = 0u64;
            let block = (rate / 100.0) as u64;
            for &(from, to) in spans {
                let mut i = (from * rate) as u64;
                while (i as f64) < to * rate {
                    for k in i..i + block {
                        let at_click = ((k as f64 / rate) - click).abs() < 0.5 / rate;
                        pcm.extend_from_slice(&(if at_click { 30000i16 } else { 0 }).to_le_bytes());
                    }
                    times.push_str(&format!("{:.6} {} {}\n", (i + block) as f64 / rate + 0.012, start, block));
                    start += block;
                    i += block;
                }
            }
            fs::write(dir.join(format!("{stem}.pcm")), pcm).unwrap();
            fs::write(dir.join(format!("{stem}.times")), times).unwrap();
        };
        write_track("microphone", 48_000.0, &[(0.0, 20.0)], 3.0);
        write_track("system", 44_100.0, &[(0.0, 4.0), (9.0, 20.0)], 13.5);
        let meta = Meta {
            started_ms: 0,
            tracks: vec![
                TrackMeta { track: Track::Microphone, device: "mic".into(), rate: 48_000 },
                TrackMeta { track: Track::System, device: "out".into(), rate: 44_100 },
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
        let loudest = |ch: usize| -> f64 {
            let (i, _) = out.iter().skip(ch).step_by(2).enumerate().max_by_key(|(_, s)| s.unsigned_abs()).unwrap();
            i as f64 / OUTPUT_RATE as f64
        };
        assert!((loudest(0) - 3.012).abs() < 0.002, "{}", loudest(0));
        assert!((loudest(1) - 13.512).abs() < 0.002, "{}", loudest(1));
        // The system track is silent in its gap.
        let gap = &out[(6 * OUTPUT_RATE as usize) * 2..(8 * OUTPUT_RATE as usize) * 2];
        assert!(gap.iter().skip(1).step_by(2).all(|&s| s == 0));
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
