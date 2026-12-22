//! Running the transcription job in the background and reporting its progress.

use crate::state::{AppState, JobHandle, JobProgress};
use pt_core::models::{self, CATALOG};
use pt_core::pipeline::{self, JobConfig, Outcome, Stage};
use pt_core::project::{Project, Status};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

/// Whether this build can use a GPU at all.
pub const GPU_BUILD: bool = cfg!(any(feature = "vulkan", feature = "metal", feature = "cuda"));

/// Threads for recognition: the physical cores, but not more than eight (no gain beyond that).
pub fn default_threads() -> usize {
    let physical = sysinfo::System::physical_core_count();
    let logical = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
    physical.unwrap_or(logical.div_ceil(2)).clamp(1, 8)
}

/// Transcribe an interview now, or after the running one if another is busy.
#[tauri::command]
pub fn start_job(app: AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<()> {
    enqueue(&app, &state, vec![id])
}

/// Transcribe several interviews one after another (the first now if nothing is running).
#[tauri::command]
pub fn queue_jobs(app: AppHandle, state: State<'_, AppState>, ids: Vec<String>) -> CmdResult<()> {
    enqueue(&app, &state, ids)
}

/// Interviews waiting for their turn, in order.
#[tauri::command]
pub fn job_queue(state: State<'_, AppState>) -> Vec<String> {
    state.queue.lock().unwrap().iter().cloned().collect()
}

fn enqueue(app: &AppHandle, state: &AppState, ids: Vec<String>) -> CmdResult<()> {
    let mut first_error = None;
    for id in ids {
        let running = state.job.lock().unwrap().as_ref().map(|j| j.project_id.clone());
        if running.as_deref() == Some(id.as_str()) || state.queue.lock().unwrap().contains(&id) {
            continue;
        }
        if running.is_some() {
            let mut queue = state.queue.lock().unwrap();
            put_in_line(&mut queue, id, |q| is_batch(state, q));
        } else if let Err(e) = launch(app, state, id) {
            first_error.get_or_insert(e);
        }
    }
    emit_queue(app, state);
    first_error.map_or(Ok(()), Err)
}

/// Add `id` to the waiting line. An interview goes ahead of the files of a batch run (but after
/// other interviews): a batch can take all night, and the researcher's own work should not wait
/// for it.
fn put_in_line(queue: &mut VecDeque<String>, id: String, is_batch: impl Fn(&str) -> bool) {
    let at = if is_batch(&id) { None } else { queue.iter().position(|q| is_batch(q)) };
    match at {
        Some(i) => queue.insert(i, id),
        None => queue.push_back(id),
    }
}

/// Whether a project is a file of a batch run.
fn is_batch(state: &AppState, id: &str) -> bool {
    state.store.load(id).is_ok_and(|p| p.batch)
}

pub(crate) fn emit_queue(app: &AppHandle, state: &AppState) {
    let queue: Vec<String> = state.queue.lock().unwrap().iter().cloned().collect();
    let _ = app.emit("queue-changed", queue);
}

/// Start the next waiting interview, skipping any that cannot start.
fn start_next(app: &AppHandle) {
    let state = app.state::<AppState>();
    loop {
        let Some(id) = state.queue.lock().unwrap().pop_front() else { break };
        match launch(app, &state, id.clone()) {
            Ok(()) => break,
            Err(e) => {
                let _ = app.emit(
                    "job-progress",
                    JobProgress {
                        project_id: id,
                        stage: Stage::Prepare,
                        stage_fraction: 0.0,
                        fraction: 0.0,
                        eta_seconds: None,
                        preview: None,
                        state: "error",
                        error: Some(e),
                    },
                );
            }
        }
    }
    emit_queue(app, &state);
}

fn launch(app: &AppHandle, state: &AppState, id: String) -> CmdResult<()> {
    let app = app.clone();
    let settings = state.settings.lock().unwrap().clone();
    let project = state.store.load(&id).map_err(err)?;
    if !project.sources.iter().any(Option::is_some) {
        return Err("this interview has no recording yet".into());
    }
    // The study's names and terms, then the researcher's own word list (Settings).
    let mut extra_glossary = project.study_id.as_deref().and_then(|s| state.studies.load(s).ok()).map(|s| s.glossary).unwrap_or_default();
    extra_glossary.extend(settings.glossary.iter().cloned());

    // The model: the project's own choice, else the preferred one, else any installed model.
    let wanted = project.model.clone().or(settings.model.clone());
    let spec = wanted
        .as_deref()
        .and_then(models::spec)
        .filter(|m| m.is_installed(&state.models_dir))
        .or_else(|| CATALOG.iter().find(|m| m.is_installed(&state.models_dir)))
        .ok_or("no speech model is installed yet")?;
    let vad_model = models::ensure_vad(&state.models_dir).map_err(err)?;

    let Some((cancel, last)) = claim(state, &project)? else { return Ok(()) };

    let cfg = JobConfig {
        model: spec.path(&state.models_dir),
        model_id: spec.id.to_string(),
        vad_model,
        voice_model: Some(models::VOICE_MODEL.path(&state.models_dir)).filter(|p| p.exists()),
        threads: if settings.threads > 0 { settings.threads } else { default_threads() },
        use_gpu: settings.use_gpu && GPU_BUILD,
        fast: settings.fast_mode,
        extra_glossary,
    };
    let store = state.store.clone();
    // A text of the researcher's own that was linked before: link that text again afterwards.
    let link_again = store.dir(&id).ok().filter(|dir| crate::manual::before_transcribe(dir));

    let spawned = std::thread::Builder::new()
        .name("transcription".into())
        .spawn(move || {
            // If the worker panics unexpectedly, release the running slot so the queue does not wedge.
            struct PanicGuard {
                app: AppHandle,
                id: String,
                armed: bool,
            }
            impl Drop for PanicGuard {
                fn drop(&mut self) {
                    if !self.armed {
                        return;
                    }
                    if let Some(event) = after_panic(&self.app.state::<AppState>(), &self.id) {
                        let _ = self.app.emit("job-progress", event);
                    }
                    start_next(&self.app);
                }
            }
            let mut guard = PanicGuard { app: app.clone(), id: id.clone(), armed: true };

            // Keep the computer awake for as long as the job runs. Closing the lid or an empty
            // battery still stops it, which is what the checkpoints are for.
            let _awake = keepawake::Builder::default()
                .idle(true)
                .sleep(true)
                .reason("Transcribing an interview")
                .app_name("Polarity Transcribe")
                .app_reverse_domain("nl.polarity.transcribe")
                .create()
                .ok();

            let publish = |p: JobProgress| {
                *last.lock().unwrap() = Some(p.clone());
                let _ = app.emit("job-progress", p);
            };
            let mut last_sent: Option<Instant> = None;
            let mut last_stage = None;
            let pid = id.clone();
            let mut on_progress = |p: pipeline::Progress| {
                // The pipeline reports very often; the UI needs a few updates per second.
                let important = last_stage != Some(p.stage) || p.preview.is_some();
                if !important && last_sent.is_some_and(|t| t.elapsed() < Duration::from_millis(250)) {
                    return;
                }
                last_sent = Some(Instant::now());
                last_stage = Some(p.stage);
                publish(JobProgress {
                    project_id: pid.clone(),
                    stage: p.stage,
                    stage_fraction: p.stage_fraction,
                    fraction: p.fraction,
                    eta_seconds: p.eta_seconds,
                    preview: p.preview,
                    state: "running",
                    error: None,
                });
            };
            let result = pipeline::run(&store, &id, &cfg, &cancel, &mut on_progress);
            if matches!(result, Ok(Outcome::Done)) {
                // In a study: the interviewer by voice (if learned), otherwise by role.
                crate::voices::name_after_job(&app.state::<AppState>(), &id);
            } else if let Some(dir) = &link_again {
                // Nothing new to link to: the transcript is still the researcher's text.
                let _ = crate::manual::write_manual(dir, crate::manual::Manual::linked());
            }

            let previous = last.lock().unwrap().clone();
            let (stage, fraction) = previous.map(|p| (p.stage, p.fraction)).unwrap_or((Stage::Prepare, 0.0));
            let finished = |state: &'static str, fraction: f32, error: Option<String>| JobProgress {
                project_id: id.clone(),
                stage: if state == "done" { Stage::Finish } else { stage },
                stage_fraction: if state == "done" { 1.0 } else { 0.0 },
                fraction,
                eta_seconds: None,
                preview: None,
                state,
                error,
            };
            let interrupted = matches!(result, Ok(Outcome::Cancelled));
            let last_event = match result {
                Ok(Outcome::Done) => finished("done", 1.0, None),
                Ok(Outcome::Cancelled) => finished("cancelled", fraction, None),
                Err(e) => finished("error", fraction, Some(format!("{e:#}"))),
            };
            let state = app.state::<AppState>();
            // Clear the handle before the final event so the UI can start another job at once.
            *state.job.lock().unwrap() = None;
            guard.armed = false;
            let _ = app.emit("job-progress", last_event);
            // An interruption by the user also stops the interviews waiting (they may need the
            // computer); deleting the interview that was running does not. Batch files stay: a
            // batch run has its own stop buttons, and the UI waits for every file it queued.
            // Stopping a batch file stops that file only.
            let deleted = !store.dir(&id).map(|d| d.exists()).unwrap_or(false);
            let batch = store.load(&id).is_ok_and(|p| p.batch);
            if interrupted && !deleted && !batch {
                state.queue.lock().unwrap().retain(|q| is_batch(&state, q));
            }
            start_next(&app);
        });
    if let Err(e) = spawned {
        *state.job.lock().unwrap() = None;
        return Err(e.to_string());
    }
    Ok(())
}

/// After the job thread of `id` panicked: release the running slot so the queue does not wedge,
/// mark the interview as failed (it can be started again; the checkpoint is kept) and return the
/// final event to send. Without that event the progress screen shows it running for ever and a
/// batch run waits for ever for this file.
fn after_panic(state: &AppState, id: &str) -> Option<JobProgress> {
    let mut job = state.job.lock().unwrap_or_else(|e| e.into_inner());
    if !job.as_ref().is_some_and(|j| j.project_id == id) {
        return None;
    }
    let previous = job.take().and_then(|j| j.last.lock().unwrap_or_else(|e| e.into_inner()).clone());
    drop(job);
    let message = "the transcription stopped unexpectedly; start it again to continue".to_string();
    let has_transcript = state.store.dir(id).is_ok_and(|dir| pipeline::has_transcript(&dir));
    let _ = state.store.update(id, |p| {
        // Transcribed before: that transcript can be opened again (see `pipeline::run`).
        p.status = if has_transcript { Status::Ready } else { Status::Failed };
        p.error = (!has_transcript).then(|| message.clone());
    });
    let (stage, fraction) = previous.map(|p| (p.stage, p.fraction)).unwrap_or((Stage::Prepare, 0.0));
    Some(JobProgress {
        project_id: id.to_string(),
        stage,
        stage_fraction: 0.0,
        fraction,
        eta_seconds: None,
        preview: None,
        state: "error",
        error: Some(message),
    })
}

type Claimed = (Arc<AtomicBool>, Arc<Mutex<Option<JobProgress>>>);

/// Take the running slot for `read` (the interview as `launch` read it) and mark it as being
/// transcribed. `None` when this interview is running already.
///
/// The mark is made under the interview's lock on a fresh copy, not on `read`: `launch` reads the
/// interview outside that lock (on the job thread when the queue moves on), so a change saved
/// since (a setting, notes, an import finishing) would otherwise be overwritten.
fn claim(state: &AppState, read: &Project) -> CmdResult<Option<Claimed>> {
    let id = &read.id;
    let cancel = Arc::new(AtomicBool::new(false));
    let last = Arc::new(Mutex::new(None));
    {
        let mut job = state.job.lock().unwrap();
        if let Some(running) = job.as_ref() {
            return if &running.project_id == id {
                Ok(None)
            } else {
                Err("another transcription is still running; wait for it to finish or interrupt it first".into())
            };
        }
        *job = Some(JobHandle { project_id: id.clone(), cancel: cancel.clone(), last: last.clone() });
    }
    let marked = state.store.update(id, |p| {
        p.status = Status::Processing;
        p.error = None;
    });
    if let Err(e) = marked {
        *state.job.lock().unwrap() = None;
        return Err(err(e));
    }
    Ok(Some((cancel, last)))
}

#[tauri::command]
pub fn cancel_job(app: AppHandle, state: State<'_, AppState>, id: String) {
    // A waiting interview just leaves the queue.
    let was_queued = {
        let mut queue = state.queue.lock().unwrap();
        let before = queue.len();
        queue.retain(|q| q != &id);
        queue.len() != before
    };
    if was_queued {
        emit_queue(&app, &state);
        return;
    }
    if let Some(job) = state.job.lock().unwrap().as_ref() {
        if job.project_id == id {
            job.cancel.store(true, Ordering::Relaxed);
        }
    }
}

/// Progress of the job for this project if it is running right now.
#[tauri::command]
pub fn job_status(state: State<'_, AppState>, id: String) -> Option<JobProgress> {
    let job = state.job.lock().unwrap();
    let job = job.as_ref().filter(|j| j.project_id == id)?;
    let last = job.last.lock().unwrap().clone();
    Some(last.unwrap_or(JobProgress {
        project_id: id,
        stage: Stage::Prepare,
        stage_fraction: 0.0,
        fraction: 0.0,
        eta_seconds: None,
        preview: None,
        state: "running",
        error: None,
    }))
}

/// Stop the running job when the application exits, so the checkpoint is left in a clean state.
pub fn stop_all(state: &AppState) {
    state.queue.lock().unwrap().clear();
    if let Some(job) = state.job.lock().unwrap().as_ref() {
        job.cancel.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interviews_go_ahead_of_batch_files() {
        let batch = |id: &str| id.starts_with('b');
        let mut queue = VecDeque::new();
        for id in ["i1", "b1", "b2", "i2", "b3", "i3"] {
            put_in_line(&mut queue, id.to_string(), batch);
        }
        assert_eq!(queue, ["i1", "i2", "i3", "b1", "b2", "b3"]);
    }

    #[test]
    fn a_change_saved_while_a_job_starts_is_kept() {
        let root = std::env::temp_dir().join(format!("pt-jobs-claim-{}", pt_core::fsutil::now_ms()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Interview", pt_core::asr::Language::Nl).unwrap();

        // The job starts from the interview as read; meanwhile the researcher's notes are saved.
        let read = state.store.load(&p.id).unwrap();
        state.store.update(&p.id, |p| p.notes = "Typed while it started".into()).unwrap();
        assert!(claim(&state, &read).unwrap().is_some());

        let now = state.store.load(&p.id).unwrap();
        assert_eq!(now.status, Status::Processing);
        assert_eq!(now.notes, "Typed while it started");
        // The same interview again: already running, nothing claimed twice.
        assert!(claim(&state, &now).unwrap().is_none());

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_job_that_crashed_is_reported_as_failed() {
        let root = std::env::temp_dir().join(format!("pt-jobs-panic-{}", pt_core::fsutil::now_ms()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Interview", pt_core::asr::Language::Nl).unwrap();
        claim(&state, &p).unwrap().unwrap();
        *state.job.lock().unwrap().as_ref().unwrap().last.lock().unwrap() = Some(JobProgress {
            project_id: p.id.clone(),
            stage: Stage::Transcribe,
            stage_fraction: 0.5,
            fraction: 0.4,
            eta_seconds: Some(600.0),
            preview: None,
            state: "running",
            error: None,
        });

        // The screens (and a batch run) wait for a final event; without one they wait for ever.
        let event = after_panic(&state, &p.id).expect("a final event");
        assert_eq!(event.state, "error");
        assert!(event.error.is_some());
        assert_eq!(event.stage, Stage::Transcribe);
        assert!(state.job.lock().unwrap().is_none());
        let now = state.store.load(&p.id).unwrap();
        assert_eq!(now.status, Status::Failed);
        assert!(now.error.is_some());

        let _ = std::fs::remove_dir_all(&root);
    }
}
