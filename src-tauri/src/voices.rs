//! Recognising the interviewer by voice within a study (proof of concept).
//!
//! The engine side is `pt_core::voices`. This module decides when that runs:
//! - learn: when an interview is marked checked, or with the study's "learn" button;
//! - recognise: after every transcription, or with "apply to the study";
//! - forget: when an interview or study is deleted, an interview leaves its study, or the
//!   researcher switches the feature off.
//!
//! Nothing happens unless the study has voice recognition switched on.

use crate::state::AppState;
use pt_core::diarize::Embedder;
use pt_core::fsutil::{read_json, write_json};
use pt_core::models;
use pt_core::pipeline::{JobReport, REPORT_FILE};
use pt_core::project::{files, Project, Review, Status};
use pt_core::study::Study;
use pt_core::transcript::Transcript;
use pt_core::voices::{self, Decision, Refusal, VoiceNaming, INTERVIEWER};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, State};

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

/// The speaker model may run next to a transcription: keep it to a few cores.
const THREADS: usize = 4;

fn voice_model(state: &AppState) -> Option<PathBuf> {
    Some(models::VOICE_MODEL.path(&state.models_dir)).filter(|p| p.exists())
}

/// The participant's code, as role naming uses it ("Respondent" or "Participant" without one).
pub fn respondent(study: &Study, project: &Project) -> String {
    match project.participant_ids.as_slice() {
        [one] => study.participant(one).map(|p| p.code.clone()),
        _ => None,
    }
    .filter(|c| !c.is_empty())
    .unwrap_or_else(|| if study.tags() == pt_core::TagLanguage::Nl { "Respondent".into() } else { "Participant".into() })
}

/// The interview has its decoded recordings (an interview imported from a ZIP file has not).
fn has_audio(dir: &Path, project: &Project) -> bool {
    project.sources.iter().enumerate().all(|(slot, s)| s.is_none() || dir.join(files::pcm(slot, false)).is_file())
}

fn transcribed(state: &AppState, p: &Project) -> bool {
    p.status == Status::Ready && state.store.dir(&p.id).is_ok_and(|d| d.join(files::TRANSCRIPT).is_file())
}

/// Keep the outcome in the interview's report, where the editor shows it.
fn record(dir: &Path, naming: Option<VoiceNaming>) {
    let path = dir.join(REPORT_FILE);
    if let Ok(mut report) = read_json::<JobReport>(&path) {
        report.voice_naming = naming;
        let _ = write_json(&path, &report);
    }
}

/// Save the names given to the speakers, unless the transcript is no longer the one that was read
/// (`read`): finding a voice takes many seconds, and an edit made meanwhile must stay.
fn save_names(state: &AppState, id: &str, read: &[u8], named: &Transcript) -> bool {
    let lock = state.store.lock(id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let Ok(path) = state.store.dir(id).map(|d| d.join(files::TRANSCRIPT)) else { return false };
    std::fs::read(&path).is_ok_and(|now| now == read) && write_json(&path, named).is_ok()
}

// ------------------------------------------------------------------ recognising

/// Look for the study's interviewer among the speakers of `transcript`, and name them when the
/// match is clear. `None` when the study does not recognise voices or has learned none yet.
/// Prints learned from this very interview are left out: it should be recognised from others.
pub fn recognise(state: &AppState, dir: &Path, project: &Project, study: &Study, transcript: &mut Transcript, respondent: &str) -> Option<(VoiceNaming, bool)> {
    recognise_with(state, dir, project, study, transcript, respondent, None)
}

fn recognise_with(
    state: &AppState,
    dir: &Path,
    project: &Project,
    study: &Study,
    transcript: &mut Transcript,
    respondent: &str,
    embedder: Option<&mut Embedder>,
) -> Option<(VoiceNaming, bool)> {
    if !study.voice_recognition {
        return None;
    }
    let mut book = {
        let _guard = state.voice_lock.lock().unwrap();
        state.voices.load(&study.id).ok()?
    };
    book.prints.retain(|p| p.person == INTERVIEWER && p.project_id != project.id);
    if book.prints.is_empty() || !has_audio(dir, project) {
        return None;
    }
    let report: Option<JobReport> = read_json(&dir.join(REPORT_FILE)).ok();
    let prints = match embedder {
        Some(e) => voices::speaker_prints(dir, project, transcript, report.as_ref(), e, None),
        None => {
            let model = voice_model(state)?;
            Embedder::load(&model, THREADS).and_then(|mut e| voices::speaker_prints(dir, project, transcript, report.as_ref(), &mut e, None))
        }
    };
    let prints = match prints {
        Ok(p) => p,
        Err(e) => {
            eprintln!("voice recognition in {}: {e:#}", project.id);
            return None;
        }
    };
    let naming = voices::find_person(INTERVIEWER, &prints, &book)?;
    let renamed = naming.decision == Decision::Auto && voices::name_interviewer(transcript, &naming.speaker, &study.interviewer_label, respondent);
    Some((naming, renamed))
}

/// After a transcription: name the speakers of an interview in a study. The interviewer by voice
/// when that is clear, otherwise by role (whoever asks the questions).
pub fn name_after_job(state: &AppState, id: &str) {
    let Ok(project) = state.store.load(id) else { return };
    let Some(study) = project.study_id.as_deref().and_then(|s| state.studies.load(s).ok()) else { return };
    let respondent = respondent(&study, &project);
    let Ok(dir) = state.store.dir(id) else { return };
    let Ok(read) = std::fs::read(dir.join(files::TRANSCRIPT)) else { return };
    let Ok(mut transcript) = serde_json::from_slice::<Transcript>(&read) else { return };
    let by_voice = recognise(state, &dir, &project, &study, &mut transcript, &respondent);
    let auto = by_voice.as_ref().is_some_and(|(n, _)| n.decision == Decision::Auto);
    let mut changed = by_voice.as_ref().is_some_and(|(_, renamed)| *renamed);
    if !auto {
        changed |= pt_core::transcript::name_by_role(&mut transcript, &study.interviewer_label, &respondent);
    }
    if changed {
        save_names(state, id, &read, &transcript);
    }
    if let Some((naming, _)) = by_voice {
        record(&dir, Some(naming));
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Applied {
    project_id: String,
    name: String,
    /// "auto" (named), "ask" (suggested in the editor), "unknown" or "none" (no speaker had
    /// enough clean speech to compare).
    outcome: &'static str,
    speaker: Option<String>,
    /// That speaker's name in the transcript (after any renaming).
    speaker_name: Option<String>,
    score: Option<f32>,
    renamed: bool,
}

/// Look for the interviewer in every transcribed interview of the study that is not checked
/// yet, and name them where the match is clear. Checked interviews keep their names.
#[tauri::command]
pub async fn apply_voices(app: AppHandle, study_id: String) -> CmdResult<Vec<Applied>> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let study = state.studies.load(&study_id).map_err(err)?;
        if !study.voice_recognition {
            return Err("voice recognition is off for this study".into());
        }
        let mut out = Vec::new();
        let projects: Vec<Project> = state
            .store
            .list()
            .into_iter()
            .filter(|p| p.study_id.as_deref() == Some(study_id.as_str()) && p.review == Review::Todo && transcribed(&state, p))
            .collect();
        // Load the ONNX speaker model once for the whole study instead of once per interview.
        let mut embedder = voice_model(&state).and_then(|m| Embedder::load(&m, THREADS).ok());
        for p in projects {
            let Ok(dir) = state.store.dir(&p.id) else { continue };
            let Ok(read) = std::fs::read(dir.join(files::TRANSCRIPT)) else { continue };
            let Ok(mut transcript) = serde_json::from_slice::<Transcript>(&read) else { continue };
            let respondent = respondent(&study, &p);
            let mut row = Applied { project_id: p.id.clone(), name: p.name.clone(), outcome: "none", speaker: None, speaker_name: None, score: None, renamed: false };
            if let Some((naming, renamed)) = recognise_with(&state, &dir, &p, &study, &mut transcript, &respondent, embedder.as_mut()) {
                let renamed = renamed && save_names(&state, &p.id, &read, &transcript);
                row.outcome = match naming.decision {
                    Decision::Auto => "auto",
                    Decision::Ask => "ask",
                    Decision::Unknown => "unknown",
                };
                row.speaker_name = transcript.speakers.iter().find(|s| s.id == naming.speaker).map(|s| s.name.clone());
                row.speaker = Some(naming.speaker.clone());
                row.score = Some(naming.score);
                row.renamed = renamed;
                record(&dir, Some(naming));
            }
            out.push(row);
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ------------------------------------------------------------------ learning

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Learned {
    project_id: String,
    name: String,
    /// "learned", or why not: "no_speaker" (no speaker carries the interviewer's name),
    /// "too_little" (too little clean speech), "mixed" (two voices under one name),
    /// "no_audio" (no decoded recording), "no_model" or "error".
    outcome: &'static str,
    seconds: Option<f32>,
    consistency: Option<f32>,
}

/// Learn the interviewer's voice from one checked interview.
fn learn_one(state: &AppState, project: &Project, study: &Study, embedder: Option<&mut Embedder>) -> Learned {
    let mut out = Learned { project_id: project.id.clone(), name: project.name.clone(), outcome: "learned", seconds: None, consistency: None };
    let refuse = |mut out: Learned, why: &'static str| {
        out.outcome = why;
        out
    };
    let Some(model) = voice_model(state) else { return refuse(out, "no_model") };
    let Ok(dir) = state.store.dir(&project.id) else { return refuse(out, "error") };
    if !has_audio(&dir, project) {
        return refuse(out, "no_audio");
    }
    let Ok(transcript) = read_json::<Transcript>(&dir.join(files::TRANSCRIPT)) else { return refuse(out, "error") };
    let names = [study.interviewer_label.as_str(), project.interviewer.as_str(), study.interviewer.as_str()];
    let Some(speaker) = voices::speaker_named(&transcript, &names) else { return refuse(out, "no_speaker") };
    let report: Option<JobReport> = read_json(&dir.join(REPORT_FILE)).ok();
    let prints = match embedder {
        Some(e) => voices::speaker_prints(&dir, project, &transcript, report.as_ref(), e, Some(&speaker)),
        None => Embedder::load(&model, THREADS).and_then(|mut e| voices::speaker_prints(&dir, project, &transcript, report.as_ref(), &mut e, Some(&speaker))),
    };
    let print = match prints {
        Ok(p) => p.into_iter().next(),
        Err(e) => {
            eprintln!("voice print of {}: {e:#}", project.id);
            return refuse(out, "error");
        }
    };
    let Some(print) = print else { return refuse(out, "too_little") };
    out.seconds = Some(print.seconds);
    out.consistency = Some((print.consistency * 1000.0).round() / 1000.0);
    match voices::refusal(&print) {
        Some(Refusal::TooLittle) => return refuse(out, "too_little"),
        Some(Refusal::Mixed) => return refuse(out, "mixed"),
        None => {}
    }
    // Re-check under the locks so an interview or study deleted/opted-out while embeddings were
    // computed can never resurrect a deleted biometric voice print.
    let _study_guard = state.study_lock.lock().unwrap();
    let _voice_guard = state.voice_lock.lock().unwrap();
    if !still_learnable(state, &study.id, &project.id) {
        return refuse(out, "error");
    }
    let saved = state.voices.load(&study.id).and_then(|mut book| {
        book.learn(INTERVIEWER, &project.id, &print);
        state.voices.save(&study.id, &book)
    });
    if let Err(e) = saved {
        eprintln!("saving the voice print of {}: {e:#}", project.id);
        return refuse(out, "error");
    }
    out
}

/// Whether a voice print computed asynchronously may still be stored (study exists with voice
/// recognition on, and the interview still exists in that study and is checked).
fn still_learnable(state: &AppState, study_id: &str, project_id: &str) -> bool {
    let Ok(study) = state.studies.load(study_id) else { return false };
    if !study.voice_recognition {
        return false;
    }
    let Ok(project) = state.store.load(project_id) else { return false };
    project.study_id.as_deref() == Some(study_id) && project.review != Review::Todo
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct VoicesChanged {
    study_id: String,
    learned: Vec<Learned>,
}

/// An interview was just marked checked: learn the interviewer's voice from it in the background
/// and tell the interface how that went.
pub fn learn_later(app: &AppHandle, project_id: String) {
    let app = app.clone();
    std::thread::spawn(move || {
        let state = app.state::<AppState>();
        let Ok(project) = state.store.load(&project_id) else { return };
        let Some(study) = project.study_id.as_deref().and_then(|s| state.studies.load(s).ok()) else { return };
        if !study.voice_recognition || !transcribed(&state, &project) {
            return;
        }
        let learned = learn_one(&state, &project, &study, None);
        if learned.outcome == "learned" || still_learnable(&state, &study.id, &project.id) {
            let _ = app.emit("voices-changed", VoicesChanged { study_id: study.id.clone(), learned: vec![learned] });
        }
    });
}

/// Learn the interviewer's voice from every checked interview of the study.
#[tauri::command]
pub async fn learn_voices(app: AppHandle, study_id: String) -> CmdResult<Vec<Learned>> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let study = state.studies.load(&study_id).map_err(err)?;
        if !study.voice_recognition {
            return Err("voice recognition is off for this study".into());
        }
        let projects: Vec<Project> = state
            .store
            .list()
            .into_iter()
            .filter(|p| p.study_id.as_deref() == Some(study_id.as_str()) && p.review != Review::Todo && transcribed(&state, p))
            .collect();
        let mut embedder = voice_model(&state).and_then(|m| Embedder::load(&m, THREADS).ok());
        Ok(projects.iter().map(|p| learn_one(&state, p, &study, embedder.as_mut())).collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

// ------------------------------------------------------------------ overview and forgetting

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintInfo {
    person: String,
    project_id: String,
    /// Name of the interview it was learned from.
    project_name: String,
    seconds: f32,
    consistency: f32,
    created_at: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceOverview {
    model_installed: bool,
    /// What the study has learned; the numbers themselves never leave the engine.
    prints: Vec<PrintInfo>,
}

fn overview(state: &AppState, study_id: &str) -> CmdResult<VoiceOverview> {
    let book = {
        let _guard = state.voice_lock.lock().unwrap();
        state.voices.load(study_id).map_err(err)?
    };
    let projects = state.store.list();
    let prints = book
        .prints
        .iter()
        .map(|p| PrintInfo {
            person: p.person.clone(),
            project_id: p.project_id.clone(),
            project_name: projects.iter().find(|x| x.id == p.project_id).map(|x| x.name.clone()).unwrap_or_default(),
            seconds: p.seconds,
            consistency: p.consistency,
            created_at: p.created_at,
        })
        .collect();
    Ok(VoiceOverview { model_installed: voice_model(state).is_some(), prints })
}

#[tauri::command]
pub fn voice_overview(state: State<'_, AppState>, study_id: String) -> CmdResult<VoiceOverview> {
    overview(&state, &study_id)
}

/// Forget what was learned from one interview, or (without `project_id`) all of the study's prints.
#[tauri::command]
pub fn forget_voices(state: State<'_, AppState>, study_id: String, project_id: Option<String>) -> CmdResult<VoiceOverview> {
    match project_id {
        Some(id) => forget_project(&state, &study_id, &id),
        None => {
            let _guard = state.voice_lock.lock().unwrap();
            state.voices.delete(&study_id).map_err(err)?;
        }
    }
    overview(&state, &study_id)
}

/// Remove what was learned from an interview: it was deleted, or left the study.
pub fn forget_project(state: &AppState, study_id: &str, project_id: &str) {
    let _guard = state.voice_lock.lock().unwrap();
    if let Ok(mut book) = state.voices.load(study_id) {
        if book.forget_project(project_id) {
            let _ = state.voices.save(study_id, &book);
        }
    }
}

/// Remove what was learned from an interview even when its project metadata was damaged and
/// its study id is no longer known.
pub fn forget_project_everywhere(state: &AppState, project_id: &str) {
    let _guard = state.voice_lock.lock().unwrap();
    for study_id in state.voices.study_ids() {
        if let Ok(mut book) = state.voices.load(&study_id) {
            if book.forget_project(project_id) {
                let _ = state.voices.save(&study_id, &book);
            }
        }
    }
}

/// Remove all prints of a study: it was deleted, or voice recognition was switched off.
pub fn forget_study(state: &AppState, study_id: &str) {
    let _guard = state.voice_lock.lock().unwrap();
    let _ = state.voices.delete(study_id);
}

#[cfg(test)]
mod tests {
    use super::*;
    use pt_core::asr::Language;

    /// The speakers are named after the interview is marked ready, so it can be open by then (with
    /// voice recognition the naming takes many seconds): the transcript as it was read before was
    /// written back over what the researcher had typed, or over their own text just linked.
    #[test]
    fn naming_the_speakers_never_undoes_an_edit_made_meanwhile() {
        let root = std::env::temp_dir().join(format!("pt-voices-race-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let study = state.studies.create("Studie", Language::Nl).unwrap();
        let mut project = state.store.create("Interview", Language::Nl).unwrap();
        project.study_id = Some(study.id.clone());
        project.status = Status::Ready;
        state.store.save(&mut project).unwrap();
        // S1 asks, S2 answers: named by role.
        let turns: Vec<_> = (0..4000)
            .map(|i| {
                let word = |t: &str, k: usize| serde_json::json!({ "k": "w", "t": t, "s": (i + k) as f64, "e": (i + k) as f64, "c": 1.0 });
                let items = if i % 2 == 0 { vec![word("Waarom?", 0)] } else { (0..6).map(|k| word("Daarom.", k)).collect() };
                serde_json::json!({ "id": format!("p{i}"), "speaker": if i % 2 == 0 { "S1" } else { "S2" }, "start": i as f64, "end": i as f64 + 1.0, "items": items })
            })
            .collect();
        let recognised: Transcript = serde_json::from_value(serde_json::json!({
            "version": 1, "language": "nl", "duration": 4000.0,
            "speakers": [{ "id": "S1", "name": "Spreker 1" }, { "id": "S2", "name": "Spreker 2" }], "paragraphs": turns
        }))
        .unwrap();
        let mut edited = recognised.clone();
        edited.paragraphs.truncate(3);
        let path = state.store.dir(&project.id).unwrap().join(files::TRANSCRIPT);

        write_json(&path, &recognised).unwrap();
        name_after_job(&state, &project.id);
        let named: Transcript = read_json(&path).unwrap();
        assert_eq!(named.speakers[0].name, "Interviewer", "named when nothing changed");

        for wait in 0..40 {
            write_json(&path, &recognised).unwrap();
            std::thread::scope(|s| {
                s.spawn(|| name_after_job(&state, &project.id));
                std::thread::sleep(std::time::Duration::from_millis(wait));
                crate::commands::save_transcript_inner(&state, &project.id, &edited).unwrap();
            });
            let now: Transcript = read_json(&path).unwrap();
            assert_eq!(now.paragraphs.len(), 3, "the edit made {wait} ms after the naming started is gone");
        }
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn still_learnable_rejects_opted_out_or_deleted_studies_and_interviews() {
        let root = std::env::temp_dir().join(format!("pt-voices-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let mut study = state.studies.create("Studie", Language::Nl).unwrap();
        study.voice_recognition = true;
        state.studies.save(&mut study).unwrap();
        let mut project = state.store.create("Interview", Language::Nl).unwrap();
        project.study_id = Some(study.id.clone());
        project.review = Review::Checked;
        state.store.save(&mut project).unwrap();

        assert!(still_learnable(&state, &study.id, &project.id));

        // Opting out blocks saving an in-flight print.
        study.voice_recognition = false;
        state.studies.save(&mut study).unwrap();
        assert!(!still_learnable(&state, &study.id, &project.id));

        // Re-enabled, then interview deleted: also blocked.
        study.voice_recognition = true;
        state.studies.save(&mut study).unwrap();
        state.store.delete(&project.id).unwrap();
        assert!(!still_learnable(&state, &study.id, &project.id));

        let _ = std::fs::remove_dir_all(&root);
    }
}
