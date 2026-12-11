//! Recording an online interview in the app (see `pt_core::record`): the microphone and the
//! computer's sound as two tracks, which become an interview with one speaker per channel.

use crate::commands::{err, new_project, view, CmdResult, ProjectView};
use crate::state::{AppState, RecorderSlot};
use pt_core::asr::Language;
use pt_core::import;
use pt_core::record::{self, Recorder};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::AtomicBool;
use tauri::{AppHandle, Manager, State};

/// The recording in the interview's folder: its only copy (`original_path` stays empty).
pub(crate) const RECORDING_FILE: &str = "recording.m4a";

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
}

#[tauri::command]
pub async fn recording_devices() -> CmdResult<RecordingDevices> {
    // Listing devices can take a moment (Core Audio, WASAPI): keep it off the main thread.
    tauri::async_runtime::spawn_blocking(|| RecordingDevices {
        microphones: record::microphones(),
        outputs: record::outputs(),
        system_audio: record::system_audio(),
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
        *slot = RecorderSlot::Starting(dir.clone());
    }
    let opts = record::Options {
        microphone,
        system,
        output,
        context: serde_json::to_value(&context).map_err(|e| e.to_string())?,
    };
    let dir_for_start = dir.clone();
    // Opening the devices waits for the system's permission question the first time.
    let started = tauri::async_runtime::spawn_blocking(move || Recorder::start(&dir_for_start, opts))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r.map_err(err));
    let mut slot = state.recorder.lock().unwrap();
    match started {
        Ok(recorder) => {
            *slot = RecorderSlot::Running(recorder);
            Ok(())
        }
        Err(e) => {
            if matches!(&*slot, RecorderSlot::Starting(p) if p == &dir) {
                *slot = RecorderSlot::Idle;
            }
            Err(e)
        }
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
        RecorderSlot::Running(r) => Some(r.status()),
        _ => None,
    }
}

/// Stop the recording and turn it into an interview, ready to be checked and transcribed.
#[tauri::command]
pub async fn stop_recording(app: AppHandle) -> CmdResult<ProjectView> {
    let recorder = {
        let state = app.state::<AppState>();
        let mut slot = state.recorder.lock().unwrap();
        match std::mem::replace(&mut *slot, RecorderSlot::Idle) {
            RecorderSlot::Running(r) => r,
            other => {
                *slot = other;
                return Err("no recording is running".into());
            }
        }
    };
    tauri::async_runtime::spawn_blocking(move || {
        let dir = recorder.dir().to_path_buf();
        recorder.stop().map_err(err)?;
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
    let recorder = {
        let state = app.state::<AppState>();
        let mut slot = state.recorder.lock().unwrap();
        match std::mem::replace(&mut *slot, RecorderSlot::Idle) {
            RecorderSlot::Running(r) => Some(r),
            other => {
                *slot = other;
                None
            }
        }
    };
    if let Some(recorder) = recorder {
        tauri::async_runtime::spawn_blocking(move || -> CmdResult<()> {
            let dir = recorder.dir().to_path_buf();
            drop(recorder);
            std::fs::remove_dir_all(&dir).map_err(|e| format!("could not delete {}: {e}", dir.display()))
        })
        .await
        .map_err(|e| e.to_string())??;
    }
    Ok(())
}

/// Recordings that were cut short (the app closed or crashed while recording) become
/// interviews after all. Returns the interviews made.
#[tauri::command]
pub async fn recover_recordings(app: AppHandle) -> CmdResult<Vec<ProjectView>> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let active = state.recorder.lock().unwrap().active_dir().map(Path::to_path_buf);
        let mut out = Vec::new();
        for dir in record::leftovers(&state.recordings_dir()) {
            if Some(&dir) == active.as_ref() {
                continue;
            }
            match finish(&state, &dir) {
                Ok(Some(p)) => out.push(view(&state, p)?),
                Ok(None) => {}
                // Left for the next start; the recordings that did work still come back.
                Err(e) => eprintln!("could not recover the recording in {}: {e}", dir.display()),
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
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
    let name = if context.name.trim().is_empty() { "Online interview".to_string() } else { context.name.clone() };
    // A study that has since been deleted: the interview goes to the library.
    let study = context.study_id.as_deref().filter(|id| state.studies.load(id).is_ok());
    let mut p = new_project(state, &name, context.language, study, false)?;
    let project_dir = state.store.dir(&p.id).map_err(err)?;
    let made = (|| -> CmdResult<bool> {
        let file = project_dir.join(RECORDING_FILE);
        let rendered = record::finish(dir, &file).map_err(err)?;
        if rendered.seconds < 1.0 {
            return Ok(false);
        }
        let mut source = import::import_source(&project_dir, 0, &file, &AtomicBool::new(false), |_| {}).map_err(err)?;
        // The date of the interview is the day it was recorded. Clear original_path so export
        // dialogs do not default to saving files inside the internal project folder (copying the
        // original still finds the file: `commands::original_file`).
        source.modified_ms = Some(meta.started_ms);
        source.original_path.clear();
        p.sources = vec![Some(source), None];
        // Left is the person at this computer, right everyone on the call.
        p.split_stereo = Some(rendered.channels == 2);
        p.speaker_count = 2;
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
    if let RecorderSlot::Running(recorder) = std::mem::replace(&mut *slot, RecorderSlot::Idle) {
        let _ = recorder.stop();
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
            tracks: vec![record::TrackMeta { track: record::Track::Microphone, device: "Mic".into(), rate: 48_000 }],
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
}
