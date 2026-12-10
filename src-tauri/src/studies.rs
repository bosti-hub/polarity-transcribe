//! Studies and their participants.
//!
//! Every change goes through `with_study`, which holds the study lock while the file is read,
//! changed and written.

use crate::commands::ProjectExtras;
use crate::state::AppState;
use pt_core::asr::Language;
use pt_core::project::files;
use pt_core::study::{codebook_changes, log_codebook, Code, CodebookEvent, Participant, Pseudonym, Study};
use serde::Deserialize;
use tauri::{AppHandle, State};

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

/// Load a study, change it and save it, all under the study lock.
pub fn with_study<T>(state: &AppState, id: &str, change: impl FnOnce(&mut Study) -> T) -> CmdResult<(Study, T)> {
    let _guard = state.study_lock.lock().unwrap();
    let mut study = state.studies.load(id).map_err(err)?;
    let out = change(&mut study);
    state.studies.save(&mut study).map_err(err)?;
    Ok((study, out))
}

/// Remove participants that were only a code and that no interview refers to any more, after
/// interview `except` stopped referring to them. Participants with attributes or notes stay.
pub fn release_participants(state: &AppState, study_id: &str, ids: &[String], except: &str) {
    if ids.is_empty() {
        return;
    }
    let still_used: Vec<String> = state
        .store
        .list()
        .into_iter()
        .filter(|p| p.id != except && p.study_id.as_deref() == Some(study_id))
        .flat_map(|p| p.participant_ids)
        .collect();
    let _ = with_study(state, study_id, |s| {
        s.participants.retain(|p| !(ids.contains(&p.id) && !still_used.contains(&p.id) && p.is_blank()));
    });
}

pub(crate) fn clean_list(items: Vec<String>, max: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for s in items {
        let s = s.trim().to_string();
        if !s.is_empty() && !out.iter().any(|o| o.eq_ignore_ascii_case(&s)) {
            out.push(s);
        }
    }
    out.truncate(max);
    out
}

#[tauri::command]
pub fn list_studies(state: State<'_, AppState>) -> Vec<Study> {
    state.studies.list()
}

#[tauri::command]
pub fn create_study(state: State<'_, AppState>, name: String, language: Language) -> CmdResult<Study> {
    if name.trim().is_empty() {
        return Err("a study needs a name".into());
    }
    let tags = language.tags_for_interface(crate::commands::interface_tags(&state));
    state.studies.create_with_tags(&name, language, tags).map_err(err)
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StudyPatch {
    name: Option<String>,
    language: Option<Language>,
    glossary: Option<Vec<String>>,
    pause_threshold: Option<f64>,
    interviewer: Option<String>,
    interviewer_label: Option<String>,
    participant_prefix: Option<String>,
    attributes: Option<Vec<String>>,
    tags: Option<Vec<String>>,
    notes: Option<String>,
    pseudonyms: Option<Vec<Pseudonym>>,
    keep_terms: Option<Vec<String>>,
    voice_recognition: Option<bool>,
    codes: Option<Vec<Code>>,
    /// What the change to the codes is, when the app makes it as one step (a merge, building the
    /// codebook, an undo): logged instead of the changes code by code.
    codebook_event: Option<CodebookEvent>,
}

/// Codes with a name and an id, one per id, at most 500. A subcode's main code must exist and be
/// a main code itself (one level of subcodes).
pub(crate) fn clean_codes(codes: Vec<Code>) -> Vec<Code> {
    let mut out: Vec<Code> = Vec::new();
    for mut c in codes {
        c.name = c.name.trim().chars().take(120).collect();
        if c.name.is_empty() || c.id.is_empty() || out.iter().any(|o| o.id == c.id) {
            continue;
        }
        out.push(c);
    }
    out.truncate(500);
    let mains: std::collections::HashSet<String> = out.iter().filter(|c| c.parent.is_empty()).map(|c| c.id.clone()).collect();
    for c in &mut out {
        if !c.parent.is_empty() && (c.parent == c.id || !mains.contains(&c.parent)) {
            c.parent.clear();
        }
    }
    out
}

#[tauri::command]
pub fn update_study(state: State<'_, AppState>, id: String, patch: StudyPatch) -> CmdResult<Study> {
    let interface = crate::commands::interface_tags(&state);
    let (study, ()) = with_study(&state, &id, |s| {
        if let Some(name) = patch.name.filter(|n| !n.trim().is_empty()) {
            s.name = name.trim().to_string();
        }
        if let Some(l) = patch.language {
            if l != s.language {
                s.tag_language = l.tags_for_interface(interface);
            }
            s.language = l;
        }
        if let Some(g) = patch.glossary {
            s.glossary = clean_list(g, 120);
        }
        if let Some(t) = patch.pause_threshold {
            s.pause_threshold = t.clamp(0.5, 60.0);
        }
        if let Some(i) = patch.interviewer {
            s.interviewer = i.trim().to_string();
        }
        if let Some(l) = patch.interviewer_label.filter(|l| !l.trim().is_empty()) {
            s.interviewer_label = l.trim().to_string();
        }
        if let Some(p) = patch.participant_prefix {
            s.participant_prefix = p.trim().chars().take(8).collect();
        }
        if let Some(a) = patch.attributes {
            s.attributes = clean_list(a, 30);
        }
        if let Some(t) = patch.tags {
            s.tags = clean_list(t, 200);
        }
        if let Some(n) = patch.notes {
            s.notes = n;
        }
        if let Some(list) = patch.pseudonyms {
            // Keep rules being typed (empty replacement) but not empty terms; one rule per term.
            let mut clean: Vec<Pseudonym> = Vec::new();
            for r in list {
                let find = r.find.trim().to_string();
                if !find.is_empty() && !clean.iter().any(|c| c.find.eq_ignore_ascii_case(&find)) {
                    clean.push(Pseudonym { find, replace: r.replace });
                }
            }
            clean.truncate(500);
            s.pseudonyms = clean;
        }
        if let Some(list) = patch.keep_terms {
            s.keep_terms = clean_list(list, 2000);
        }
        if let Some(on) = patch.voice_recognition {
            s.voice_recognition = on;
        }
        let now = pt_core::fsutil::now_ms();
        let stamped = patch.codebook_event.map(|e| CodebookEvent { at: now, ..e });
        if let Some(codes) = patch.codes {
            let old = std::mem::take(&mut s.codes);
            s.codes = clean_codes(codes);
            pt_core::study::stamp_codes(&old, &mut s.codes, now);
            let events = match stamped {
                Some(e) => vec![e],
                None => codebook_changes(&old, &s.codes, now),
            };
            log_codebook(&mut s.codebook_log, events);
        } else if let Some(e) = stamped {
            log_codebook(&mut s.codebook_log, vec![e]);
        }
    })?;
    // Switched off: the prints learned so far are deleted, not kept for later.
    if !study.voice_recognition {
        crate::voices::forget_study(&state, &id);
    }
    Ok(study)
}

/// Snapshot any study codes referenced by an interview's codings or proposals (plus their parent
/// codes) into `extras.codes` before the interview leaves the study, so codings are never orphaned.
pub(crate) fn preserve_study_codes(state: &AppState, study_codes: &[Code], project_id: &str) {
    if study_codes.is_empty() {
        return;
    }
    let Ok(dir) = state.store.dir(project_id) else { return };
    let path = dir.join(files::EXTRAS);
    let Ok(mut extras) = pt_core::fsutil::read_json::<ProjectExtras>(&path) else { return };
    let mut needed: std::collections::HashSet<&str> = extras
        .codings
        .iter()
        .map(|c| c.code.as_str())
        .chain(extras.proposals.iter().map(|p| p.code.as_str()))
        .filter(|id| !id.is_empty())
        .collect();
    if needed.is_empty() {
        return;
    }
    let parents: Vec<&str> = study_codes
        .iter()
        .filter(|c| needed.contains(c.id.as_str()) && !c.parent.is_empty())
        .map(|c| c.parent.as_str())
        .collect();
    needed.extend(parents);
    let mut changed = false;
    for c in study_codes {
        if needed.contains(c.id.as_str()) && !extras.codes.iter().any(|x| x.id == c.id) {
            extras.codes.push(c.clone());
            changed = true;
        }
    }
    if changed {
        let _ = pt_core::fsutil::write_json(&path, &extras);
    }
}

/// Delete a study. Its interviews are deleted too, or kept as interviews without a study.
#[tauri::command]
pub fn delete_study(app: AppHandle, state: State<'_, AppState>, id: String, delete_interviews: bool) -> CmdResult<()> {
    // Capture codebook before deleting the study so kept interviews retain their codes, and
    // delete biometric voice prints + study record first under study_lock.
    let study_codes = {
        let _guard = state.study_lock.lock().unwrap();
        let codes = state.studies.load(&id).map(|s| s.codes).unwrap_or_default();
        crate::voices::forget_study(&state, &id);
        state.studies.delete(&id).map_err(err)?;
        codes
    };
    for mut p in state.store.list().into_iter().filter(|p| p.study_id.as_deref() == Some(id.as_str())) {
        if delete_interviews {
            crate::commands::delete_project_files(&state, &p.id)?;
        } else {
            preserve_study_codes(&state, &study_codes, &p.id);
            p.study_id = None;
            p.participant_ids.clear();
            state.store.save(&mut p).map_err(err)?;
        }
    }
    if delete_interviews {
        crate::jobs::emit_queue(&app, &state);
    }
    Ok(())
}

/// Add (empty id) or replace a participant. A new participant without a code gets the next one.
#[tauri::command]
pub fn save_participant(state: State<'_, AppState>, study_id: String, participant: Participant) -> CmdResult<Study> {
    let (study, ()) = with_study(&state, &study_id, |s| {
        let mut p = participant;
        p.code = p.code.trim().to_string();
        if p.id.is_empty() {
            p.id = pt_core::study::new_id();
            if p.code.is_empty() {
                p.code = s.next_code();
            }
            s.participants.push(p);
        } else if let Some(slot) = s.participants.iter_mut().find(|x| x.id == p.id) {
            if p.code.is_empty() {
                p.code = slot.code.clone();
            }
            *slot = p;
        }
    })?;
    Ok(study)
}

/// Remove a participant and unlink it from every interview.
#[tauri::command]
pub fn delete_participant(state: State<'_, AppState>, study_id: String, participant_id: String) -> CmdResult<Study> {
    for mut p in state.store.list().into_iter().filter(|p| p.participant_ids.contains(&participant_id)) {
        p.participant_ids.retain(|x| x != &participant_id);
        state.store.save(&mut p).map_err(err)?;
    }
    let (study, ()) = with_study(&state, &study_id, |s| s.participants.retain(|p| p.id != participant_id))?;
    Ok(study)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::Coding;

    #[test]
    fn preserve_study_codes_copies_used_codes_and_their_parents_into_extras() {
        let root = std::env::temp_dir().join(format!("pt-studies-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Interview", Language::Nl).unwrap();
        let dir = state.store.dir(&p.id).unwrap();

        let mut extras = ProjectExtras::default();
        let mut coding = Coding::default();
        coding.code = "sub1".into();
        extras.codings.push(coding);
        pt_core::fsutil::write_json(&dir.join(files::EXTRAS), &extras).unwrap();

        let study_codes = vec![
            Code { id: "main1".into(), name: "Emoties".into(), ..Default::default() },
            Code { id: "sub1".into(), name: "Boosheid".into(), parent: "main1".into(), ..Default::default() },
            Code { id: "unused".into(), name: "Overig".into(), ..Default::default() },
        ];
        preserve_study_codes(&state, &study_codes, &p.id);

        let saved: ProjectExtras = pt_core::fsutil::read_json(&dir.join(files::EXTRAS)).unwrap();
        let ids: Vec<&str> = saved.codes.iter().map(|c| c.id.as_str()).collect();
        assert_eq!(ids, vec!["main1", "sub1"]);

        let _ = std::fs::remove_dir_all(&root);
    }
}
