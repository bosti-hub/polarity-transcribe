//! Recording an interview in the app (see `pt_core::record`): either online (microphone +
//! computer sound as two tracks) or in the same room (microphone only).

use crate::commands::{err, new_project, view, CmdResult, ProjectView};
use crate::state::{AppState, RecorderSlot, StartAbort};
use pt_core::asr::Language;
use pt_core::import;
use pt_core::record::{self, Recorder};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::AtomicBool;
use tauri::{AppHandle, Manager, State};

/// The recording in the interview's folder: its only copy (`original_path` stays empty).
pub(crate) const RECORDING_FILE: &str = "recording.m4a";

/// Peak threshold below which a rendered track is treated as digitally silent.
const AUDIBLE_PEAK: f32 = 0.001;

/// What a recording is for. Stored with it, so a recording cut short by a crash still becomes
/// the interview it was meant to be.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingContext {
    pub name: String,
    pub language: Language,
    #[serde(default)]
    pub study_id: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingDevices {
    microphones: Vec<record::Device>,
    outputs: Vec<record::Device>,
    system_audio: record::SystemAudio,
    system_audio_mode: record::SystemAudioMode,
    free_bytes: Option<u64>,
}

#[tauri::command]
pub async fn recording_devices(state: State<'_, AppState>) -> CmdResult<RecordingDevices> {
    let rec_dir = state.recordings_dir();
    // Listing devices can take a moment (Core Audio, WASAPI): keep it off the main thread.
    tauri::async_runtime::spawn_blocking(move || RecordingDevices {
        microphones: record::microphones(),
        outputs: record::outputs(),
        system_audio: record::system_audio(),
        system_audio_mode: record::system_audio_mode(),
        free_bytes: record::free_disk_bytes(&rec_dir),
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn start_recording(
    state: State<'_, AppState>,
    microphone: Option<String>,
    system: bool,
    output: Option<String>,
    include_self: Option<bool>,
    context: RecordingContext,
) -> CmdResult<()> {
    let dir = state.recordings_dir().join(uuid_like());
    {
        let mut slot = state.recorder.lock().unwrap();
        if !matches!(*slot, RecorderSlot::Idle) {
            return Err("a recording is already running".into());
        }
        // Claim the folder before spawn_blocking so recover_recordings cannot touch it and
        // concurrent start_recording calls are rejected immediately.
        *slot = RecorderSlot::Starting { dir: dir.clone(), abort: None };
    }
    let opts = record::Options {
        microphone,
        system,
        output,
        include_self: include_self.unwrap_or(false),
        context: serde_json::to_value(&context).map_err(|e| e.to_string())?,
    };
    let dir_for_start = dir.clone();
    // Opening the devices waits for the system's permission question the first time.
    let started = tauri::async_runtime::spawn_blocking(move || Recorder::start(&dir_for_start, opts))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r.map_err(err));
    // Check whether discard_recording or stop_on_exit aborted startup while devices were opening.
    let aborted = {
        let mut slot = state.recorder.lock().unwrap_or_else(|e| e.into_inner());
        let pending_abort = match &*slot {
            RecorderSlot::Starting { dir: p, abort } if p == &dir => *abort,
            _ => Some(StartAbort::Discard),
        };
        match (started, pending_abort) {
            (Ok(recorder), None) => {
                // Keep the laptop awake while recording; released automatically on stop, discard or exit.
                let awake = keepawake::Builder::default()
                    .idle(true)
                    .sleep(true)
                    .reason("Recording an interview")
                    .app_name("Polarity Transcribe")
                    .create()
                    .ok();
                *slot = RecorderSlot::Running(recorder, awake);
                return Ok(());
            }
            (Ok(recorder), Some(reason)) => {
                if matches!(&*slot, RecorderSlot::Starting { dir: p, .. } if p == &dir) {
                    *slot = RecorderSlot::Idle;
                }
                Some((Some(recorder), reason))
            }
            (Err(e), _) => {
                if matches!(&*slot, RecorderSlot::Starting { dir: p, .. } if p == &dir) {
                    *slot = RecorderSlot::Idle;
                }
                drop(slot);
                let _ = std::fs::remove_dir_all(&dir);
                return Err(e);
            }
        }
    };
    if let Some((Some(recorder), reason)) = aborted {
        let _ = tauri::async_runtime::spawn_blocking(move || {
            let rec_dir = recorder.dir().to_path_buf();
            let _ = recorder.stop();
            if reason == StartAbort::Discard {
                let _ = std::fs::remove_dir_all(&rec_dir);
            }
        })
        .await;
    }
    Err("recording cancelled".into())
}

/// Switch the microphone while a recording is running (`None` = follow the system default).
#[tauri::command]
pub fn switch_recording_microphone(state: State<'_, AppState>, microphone: Option<String>) -> CmdResult<()> {
    match &*state.recorder.lock().unwrap() {
        RecorderSlot::Running(r, _) => r.switch_microphone(microphone).map_err(err),
        _ => Err("no recording is running".into()),
    }
}

/// The recording test's chime, on the output whose sound is recorded (`None` = the default).
/// Returns when it has played.
#[tauri::command]
pub async fn play_test_tone(output: Option<String>, seconds: f32) -> CmdResult<()> {
    tauri::async_runtime::spawn_blocking(move || record::play_chime(output.as_deref(), seconds.clamp(0.5, 10.0)).map_err(err))
        .await
        .map_err(|e| e.to_string())?
}

fn uuid_like() -> String {
    format!("rec-{}", pt_core::study::new_id())
}

#[tauri::command]
pub fn recording_status(state: State<'_, AppState>) -> Option<record::Status> {
    match &*state.recorder.lock().unwrap() {
        RecorderSlot::Running(r, _) => Some(r.status()),
        _ => None,
    }
}

/// Stop the recording and turn it into an interview, ready to be checked and transcribed.
#[tauri::command]
pub async fn stop_recording(app: AppHandle) -> CmdResult<ProjectView> {
    let (recorder, _awake) = {
        let state = app.state::<AppState>();
        let mut slot = state.recorder.lock().unwrap();
        match std::mem::replace(&mut *slot, RecorderSlot::Idle) {
            RecorderSlot::Running(r, a) => (r, a),
            other => {
                *slot = other;
                return Err("no recording is running".into());
            }
        }
    };
    tauri::async_runtime::spawn_blocking(move || {
        let dir = recorder.dir().to_path_buf();
        recorder.stop().map_err(err)?;
        drop(_awake);
        let state = app.state::<AppState>();
        let p = finish(&state, &dir)?.ok_or("the recording is empty")?;
        view(&state, p)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Stop the recording and throw it away.
#[tauri::command]
pub async fn discard_recording(app: AppHandle) -> CmdResult<()> {
    let running = {
        let state = app.state::<AppState>();
        let mut slot = state.recorder.lock().unwrap_or_else(|e| e.into_inner());
        discard_slot(&mut slot)
    };
    if let Some((recorder, awake)) = running {
        tauri::async_runtime::spawn_blocking(move || -> CmdResult<()> {
            let dir = recorder.dir().to_path_buf();
            drop(recorder);
            drop(awake);
            std::fs::remove_dir_all(&dir).map_err(|e| format!("could not delete {}: {e}", dir.display()))
        })
        .await
        .map_err(|e| e.to_string())??;
    }
    Ok(())
}

fn discard_slot(slot: &mut RecorderSlot) -> Option<(Recorder, Option<keepawake::KeepAwake>)> {
    match std::mem::replace(slot, RecorderSlot::Idle) {
        RecorderSlot::Running(r, a) => Some((r, a)),
        RecorderSlot::Starting { dir, .. } => {
            // Keep the slot claimed until start_recording finishes opening devices, then it sees Discard.
            *slot = RecorderSlot::Starting { dir, abort: Some(StartAbort::Discard) };
            None
        }
        RecorderSlot::Idle => None,
    }
}

/// What became of the recordings that were cut short.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recovered {
    /// The interviews made.
    made: Vec<ProjectView>,
    /// Why others could not be made into one; they are kept and tried again at the next start.
    failed: Vec<String>,
}

/// Recordings that were cut short (the app closed or crashed while recording) become
/// interviews after all.
#[tauri::command]
pub async fn recover_recordings(app: AppHandle) -> CmdResult<Recovered> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let active = state.recorder.lock().unwrap().active_dir().map(Path::to_path_buf);
        let mut out = Recovered { made: Vec::new(), failed: Vec::new() };
        for dir in record::leftovers(&state.recordings_dir()) {
            if Some(&dir) == active.as_ref() {
                continue;
            }
            match finish(&state, &dir) {
                Ok(Some(p)) => out.made.push(view(&state, p)?),
                Ok(None) => {}
                // Left for the next start; the recordings that did work still come back.
                Err(e) => {
                    eprintln!("could not recover the recording in {}: {e}", dir.display());
                    out.failed.push(e);
                }
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The interview a recording goes into. Until the recording is in it, it is marked like a file of
/// a batch run: hidden, and removed at the next start when the app is closed or crashes now. The
/// recording itself is still in its folder then and becomes an interview after all.
fn begin_interview(state: &AppState, context: &RecordingContext) -> CmdResult<pt_core::project::Project> {
    let name = if context.name.trim().is_empty() { "Interview" } else { &context.name };
    // A study that has since been deleted: the interview goes to the library.
    let study = context.study_id.as_deref().filter(|id| state.studies.load(id).is_ok());
    let mut p = new_project(state, name, context.language, study, false)?;
    p.batch = true;
    state.store.save(&mut p).map_err(err)?;
    Ok(p)
}

/// Make an interview of a stopped (or cut short) recording folder: render the tracks into one
/// file in a new project, import that, and remove the folder. `None` for an empty recording,
/// which is removed.
fn finish(state: &AppState, dir: &Path) -> CmdResult<Option<pt_core::project::Project>> {
    let meta = record::read_meta(dir).map_err(err)?;
    let context: RecordingContext = serde_json::from_value(meta.context.clone()).unwrap_or_else(|_| RecordingContext {
        name: String::new(),
        language: Language::Nl,
        study_id: None,
    });
    let mut p = begin_interview(state, &context)?;
    let project_dir = state.store.dir(&p.id).map_err(err)?;
    let made = (|| -> CmdResult<bool> {
        let file = project_dir.join(RECORDING_FILE);
        let rendered = record::finish(dir, &file).map_err(err)?;
        if rendered.seconds < 1.0 {
            return Ok(false);
        }
        // Split stereo only when both channels actually captured audible sound; if the computer's
        // sound track stayed silent, fall back to single-channel speaker diarisation on the live
        // channel so the transcript still separates voices instead of assigning an empty track.
        let split = should_split_stereo(&rendered);
        let never = AtomicBool::new(false);
        let imported = if split {
            import::import_two_tracks(&project_dir, 0, &file, &never, |_| {})
        } else {
            import::import_source(&project_dir, 0, &file, &never, |_| {})
        };
        let mut source = imported.map_err(err)?;
        // The date of the interview is the day it was recorded. Clear original_path so export
        // dialogs do not default to saving files inside the internal project folder (copying the
        // original still finds the file: `commands::original_file`).
        source.modified_ms = Some(meta.started_ms);
        source.original_path.clear();
        p.sources = vec![Some(source), None];
        p.split_stereo = Some(split);
        p.speaker_count = 2;
        p.batch = false;
        state.store.save(&mut p).map_err(err)?;
        Ok(true)
    })();
    match made {
        Ok(true) => {
            let _ = std::fs::remove_dir_all(dir);
            Ok(Some(p))
        }
        Ok(false) => {
            discard_project(state, &p);
            let _ = std::fs::remove_dir_all(dir);
            Ok(None)
        }
        Err(e) => {
            // Keep the recording itself: it is tried again at the next start.
            discard_project(state, &p);
            Err(e)
        }
    }
}

/// Whether a rendered recording actually has two live speaker channels to split.
fn should_split_stereo(rendered: &record::Rendered) -> bool {
    rendered.channels == 2
        && rendered.channel_peaks.first().copied().unwrap_or(0.0) >= AUDIBLE_PEAK
        && rendered.channel_peaks.get(1).copied().unwrap_or(0.0) >= AUDIBLE_PEAK
}

/// Remove a half-created interview and release any blank participant code reserved for it.
fn discard_project(state: &AppState, p: &pt_core::project::Project) {
    let _ = crate::commands::delete_project_files(state, &p.id);
    if let Some(study) = &p.study_id {
        crate::studies::release_participants(state, study, &p.participant_ids, &p.id);
    }
}

/// Stop a recording when the app quits; it is made into an interview at the next start.
pub fn stop_on_exit(state: &AppState) {
    let mut slot = state.recorder.lock().unwrap_or_else(|e| e.into_inner());
    match std::mem::replace(&mut *slot, RecorderSlot::Idle) {
        RecorderSlot::Running(recorder, awake) => {
            let _ = recorder.stop();
            drop(awake);
        }
        RecorderSlot::Starting { dir, .. } => {
            *slot = RecorderSlot::Starting { dir, abort: Some(StartAbort::Exit) };
        }
        RecorderSlot::Idle => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failed_finish_releases_the_participant_reserved_in_the_study() {
        let root = std::env::temp_dir().join(format!("pt-recording-test-{}", pt_core::fsutil::now_ms()));
        let state = AppState::new(root.clone()).unwrap();
        let study = state.studies.create("Studie", Language::Nl).unwrap();

        // A recording folder with metadata pointing at the study, but no audio track files on disk.
        let rec_dir = state.recordings_dir().join("rec-broken");
        std::fs::create_dir_all(&rec_dir).unwrap();
        let meta = record::Meta {
            started_ms: 1_700_000_000_000,
            tracks: vec![record::TrackMeta {
                track: record::Track::Microphone,
                device: "Mic".into(),
                rate: 48_000,
                segments: Vec::new(),
            }],
            stopped: true,
            context: serde_json::to_value(RecordingContext {
                name: "Test".into(),
                language: Language::Nl,
                study_id: Some(study.id.clone()),
            })
            .unwrap(),
        };
        pt_core::fsutil::write_json(&rec_dir.join("recording.json"), &meta).unwrap();

        assert!(finish(&state, &rec_dir).is_err());
        assert!(state.store.list().is_empty());
        assert!(state.studies.load(&study.id).unwrap().participants.is_empty());

        let _ = std::fs::remove_dir_all(&root);
    }

    /// Needs FFmpeg (PT_FFMPEG or on the path); without it the test does nothing.
    #[test]
    fn a_soft_microphone_beside_loud_call_audio_keeps_its_track() {
        if std::process::Command::new(pt_core::ffmpeg::ffmpeg_path()).arg("-version").output().is_err() {
            return;
        }
        let root = std::env::temp_dir().join(format!("pt-recording-soft-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let dir = state.recordings_dir().join("rec-soft");
        std::fs::create_dir_all(&dir).unwrap();
        // 20 s: a question of one second into a soft microphone, the other person the rest of it.
        let tone = |loud: fn(usize) -> f32| -> Vec<u8> {
            (0..20 * 48_000).flat_map(|i| ((loud(i / 48_000) * (i as f32 * 0.05).sin() * 32_767.0) as i16).to_le_bytes()).collect()
        };
        let times: String = (0..200).map(|i| format!("{:.6} {} 4800\n", (i + 1) as f64 / 10.0, i * 4_800)).collect();
        for (stem, pcm) in [("microphone", tone(|s| if s == 9 { 0.012 } else { 0.0 })), ("system", tone(|s| if s == 9 { 0.0 } else { 0.8 }))] {
            std::fs::write(dir.join(format!("{stem}.pcm")), pcm).unwrap();
            std::fs::write(dir.join(format!("{stem}.times")), &times).unwrap();
        }
        let track = |track| record::TrackMeta { track, device: String::new(), rate: 48_000, segments: Vec::new() };
        let meta = record::Meta {
            started_ms: 1_700_000_000_000,
            tracks: vec![track(record::Track::Microphone), track(record::Track::System)],
            stopped: true,
            context: serde_json::Value::Null,
        };
        pt_core::fsutil::write_json(&dir.join("recording.json"), &meta).unwrap();

        let p = finish(&state, &dir).unwrap().unwrap();
        assert_eq!(p.layout(), pt_core::project::Layout::SplitStereo);
        assert_eq!(p.sources[0].as_ref().unwrap().channels, 2);
        assert!(!p.batch && !dir.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn closing_the_app_while_a_recording_is_processed_leaves_no_empty_interview() {
        let root = std::env::temp_dir().join(format!("pt-recording-half-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let context = RecordingContext { name: "P03".into(), language: Language::Nl, study_id: None };
        begin_interview(&state, &context).unwrap();
        // The next start.
        state.store.sweep();
        assert!(state.store.list().is_empty());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn split_stereo_turns_off_when_system_track_is_silent() {
        let two_live = record::Rendered { channels: 2, seconds: 10.0, channel_peaks: vec![0.4, 0.3] };
        let silent_sys = record::Rendered { channels: 2, seconds: 10.0, channel_peaks: vec![0.4, 0.0] };
        let mono = record::Rendered { channels: 1, seconds: 10.0, channel_peaks: vec![0.4] };
        assert!(should_split_stereo(&two_live));
        assert!(!should_split_stereo(&silent_sys));
        assert!(!should_split_stereo(&mono));
    }

    #[test]
    fn discard_and_stop_on_exit_mark_starting_slot_aborted() {
        let dir = std::path::PathBuf::from("rec-starting");
        let mut slot = RecorderSlot::Starting { dir: dir.clone(), abort: None };
        assert!(discard_slot(&mut slot).is_none());
        assert!(matches!(slot, RecorderSlot::Starting { dir: ref p, abort: Some(StartAbort::Discard) } if p == &dir));

        let root = std::env::temp_dir().join(format!("pt-rec-exit-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        *state.recorder.lock().unwrap() = RecorderSlot::Starting { dir: dir.clone(), abort: None };
        stop_on_exit(&state);
        assert!(matches!(&*state.recorder.lock().unwrap(), RecorderSlot::Starting { dir: p, abort: Some(StartAbort::Exit) } if p == &dir));
        let _ = std::fs::remove_dir_all(&root);
    }
}
