//! Studies and their participants.
//!
//! Single-file changes use `with_study`. Study-wide coding changes share the same lock.

use crate::commands::AnonymizeRule;
#[cfg(test)]
use crate::commands::ProjectExtras;
use crate::state::AppState;
use pt_core::asr::Language;
use pt_core::project::files;
use pt_core::study::{codebook_changes, log_codebook, Code, CodebookEvent, Participant, Pseudonym, Study, MAX_CODES, MAX_PSEUDONYMS};
use serde::Deserialize;
use tauri::{AppHandle, State};

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

/// Load a study, change it and save it, all under the study lock.
pub fn with_study<T>(state: &AppState, id: &str, change: impl FnOnce(&mut Study) -> T) -> CmdResult<(Study, T)> {
    let _guard = state.study_lock.lock().unwrap();
    crate::coding_edit::check_pending(state)?;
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
    language_model: Option<bool>,
    codes: Option<Vec<Code>>,
    /// What the change to the codes is, when the app makes it as one step (a merge, building the
    /// codebook, an undo): logged instead of the changes code by code.
    codebook_event: Option<CodebookEvent>,
    custom_tags: Option<Vec<String>>,
    hidden_tags: Option<Vec<String>>,
}

/// Codes with a name and an id, one per id, at most [`MAX_CODES`]. A subcode's main code must exist and be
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
    out.truncate(MAX_CODES);
    let mains: std::collections::HashSet<String> = out.iter().filter(|c| c.parent.is_empty()).map(|c| c.id.clone()).collect();
    for c in &mut out {
        if !c.parent.is_empty() && (c.parent == c.id || !mains.contains(&c.parent)) {
            c.parent.clear();
        }
    }
    out
}

/// Refuse a codebook that is too long rather than cut it off: the passages coded with the codes that
/// fall off would be lost without a word.
fn fits(codes: Option<&[Code]>) -> CmdResult<()> {
    if codes.is_some_and(|c| c.len() > MAX_CODES) {
        return Err(format!("a codebook holds at most {MAX_CODES} codes"));
    }
    Ok(())
}

/// Keep rules being typed (empty replacement) but not empty terms; one rule per term.
fn clean_rules(list: Vec<Pseudonym>) -> Vec<Pseudonym> {
    let mut clean: Vec<Pseudonym> = Vec::new();
    for r in list {
        let find = r.find.trim().to_string();
        if !find.is_empty() && !clean.iter().any(|c| c.find.eq_ignore_ascii_case(&find)) {
            clean.push(Pseudonym { find, replace: r.replace });
        }
    }
    clean.truncate(MAX_PSEUDONYMS);
    clean
}

pub(crate) fn set_codes(s: &mut Study, codes: Option<Vec<Code>>, event: Option<CodebookEvent>) {
    let now = pt_core::fsutil::now_ms();
    let stamped = event.map(|e| CodebookEvent { at: now, ..e });
    if let Some(codes) = codes {
        let old = std::mem::take(&mut s.codes);
        s.codes = clean_codes(codes);
        // An undo restores the original creation dates, including unknown dates in legacy studies.
        if !stamped.as_ref().is_some_and(|e| e.kind == "undone") {
            pt_core::study::stamp_codes(&old, &mut s.codes, now);
        }
        let events = match stamped {
            Some(e) => vec![e],
            None => codebook_changes(&old, &s.codes, now),
        };
        log_codebook(&mut s.codebook_log, events);
    } else if let Some(e) = stamped {
        log_codebook(&mut s.codebook_log, vec![e]);
    }
}

#[tauri::command]
pub fn update_study(state: State<'_, AppState>, id: String, patch: StudyPatch) -> CmdResult<Study> {
    fits(patch.codes.as_deref())?;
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
            s.pseudonyms = clean_rules(list);
        }
        if let Some(list) = patch.keep_terms {
            s.keep_terms = clean_list(list, 2000);
        }
        if let Some(on) = patch.voice_recognition {
            s.voice_recognition = on;
        }
        if let Some(list) = patch.custom_tags {
            s.custom_tags = clean_list(list, 50);
        }
        if let Some(list) = patch.hidden_tags {
            s.hidden_tags = Some(clean_list(list, 20));
        }
        if let Some(on) = patch.language_model {
            s.language_model = Some(on);
        }
        set_codes(s, patch.codes, patch.codebook_event);
    })?;
    // Switched off: the prints learned so far are deleted, not kept for later.
    if !study.voice_recognition {
        crate::voices::forget_study(&state, &id);
    }
    Ok(study)
}

/// Studies from before the choice (version 1.0.0 and older): the language model stays on offer where
/// one was already used, and is off everywhere else. A study with an unreadable interview is left
/// for a later start.
pub(crate) fn settle_model_use(state: &AppState) {
    if !state.studies.list().iter().any(|s| s.language_model.is_none()) {
        return;
    }
    let projects = state.store.list();
    let _guard = state.study_lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    for mut study in state.studies.list().into_iter().filter(|s| s.language_model.is_none()) {
        let mut used = study.codebook_log.iter().any(|e| e.kind == "built" || e.kind == "descriptions");
        let mut readable = true;
        for p in projects.iter().filter(|p| p.study_id.as_deref() == Some(&study.id)) {
            let extras = state.store.dir(&p.id).map_err(err).and_then(|dir| crate::commands::read_extras(&dir.join(files::EXTRAS)));
            match extras {
                Ok(extras) => used |= extras.used_model(),
                Err(_) => readable = false,
            }
        }
        if !used && !readable {
            continue;
        }
        study.language_model = Some(used);
        // Written directly: settling this is not a change the researcher made.
        if let Ok(path) = state.studies.path(&study.id) {
            let _ = pt_core::fsutil::write_json(&path, &study);
        }
    }
}

/// What an interview needs of its study, kept in its `extras` before it leaves the study: the
/// codes its codings and proposals refer to (plus their parent codes), so codings are never
/// orphaned, and the study's pseudonym rules, so its exports stay pseudonymised (and the names
/// stay known when the study is deleted). A rule of the interview's own for the same term stays.
pub(crate) fn preserve_from_study(state: &AppState, study: &Study, project_id: &str) -> CmdResult<()> {
    if study.codes.is_empty() && study.pseudonyms.is_empty() {
        return Ok(());
    }
    let path = state.store.dir(project_id).map_err(err)?.join(files::EXTRAS);
    let mut extras = crate::commands::read_extras(&path)?;
    let mut changed = false;
    let term = |s: &str| s.trim().to_lowercase();
    for r in &study.pseudonyms {
        if !term(&r.find).is_empty() && !extras.anonymize.iter().any(|x| term(&x.find) == term(&r.find)) {
            extras.anonymize.push(AnonymizeRule { find: r.find.clone(), replace: r.replace.clone() });
            changed = true;
        }
    }
    let mut needed: std::collections::HashSet<&str> = extras
        .codings
        .iter()
        .map(|c| c.code.as_str())
        .chain(extras.proposals.iter().map(|p| p.code.as_str()))
        .filter(|id| !id.is_empty())
        .collect();
    let parents: Vec<&str> = study
        .codes
        .iter()
        .filter(|c| needed.contains(c.id.as_str()) && !c.parent.is_empty())
        .map(|c| c.parent.as_str())
        .collect();
    needed.extend(parents);
    for c in &study.codes {
        if needed.contains(c.id.as_str()) && !extras.codes.iter().any(|x| x.id == c.id) {
            extras.codes.push(c.clone());
            changed = true;
        }
    }
    if changed {
        pt_core::fsutil::write_json(&path, &extras).map_err(err)?;
    }
    Ok(())
}

/// Delete a study. Its interviews are deleted too, or kept as interviews without a study.
/// Off the main thread (`async`): deleting interviews can wait for their imports and jobs.
#[tauri::command(async)]
pub fn delete_study(app: AppHandle, state: State<'_, AppState>, id: String, delete_interviews: bool) -> CmdResult<()> {
    let result = remove_study(&state, &id, delete_interviews);
    if delete_interviews {
        crate::jobs::emit_queue(&app, &state);
    }
    result
}

/// The interviews first, every one of them even when one fails; the study itself only when all
/// went well, so no interview is left pointing to a study that is gone.
pub(crate) fn remove_study(state: &AppState, id: &str, delete_interviews: bool) -> CmdResult<()> {
    // Capture the study so kept interviews retain their codes and pseudonym rules, and delete the
    // biometric voice prints straight away.
    let study = {
        let _guard = state.study_lock.lock().unwrap();
        crate::coding_edit::check_pending(state)?;
        let study = state.studies.load(id).map_err(err)?;
        crate::voices::forget_study(state, id);
        study
    };
    let mut failed: Vec<String> = Vec::new();
    for p in state.store.list().into_iter().filter(|p| p.study_id.as_deref() == Some(id)) {
        let done = if delete_interviews {
            crate::commands::delete_project_files(state, &p.id)
        } else {
            if preserve_from_study(state, &study, &p.id).is_err() {
                failed.push(p.name);
                continue;
            }
            state
                .store
                .update(&p.id, |p| {
                    p.study_id = None;
                    p.participant_ids.clear();
                })
                .map(|_| ())
                .map_err(err)
        };
        if let Err(e) = done {
            eprintln!("deleting study {id}, interview {}: {e}", p.id);
            failed.push(p.name);
        }
    }
    if !failed.is_empty() {
        return Err(format!("the study was kept, because these interviews could not be {}: {}", if delete_interviews { "deleted" } else { "taken out of it" }, failed.join(", ")));
    }
    let _guard = state.study_lock.lock().unwrap();
    // Again under the lock: a print learned while the interviews were handled goes too.
    crate::voices::forget_study(state, id);
    crate::coding_edit::forget(&state.data_dir, id).map_err(err)?;
    state.studies.delete(id).map_err(err)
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

/// Remove a participant and unlink it from every interview of the study.
/// Off the main thread (`async`): it reads every interview.
#[tauri::command(async)]
pub fn delete_participant(state: State<'_, AppState>, study_id: String, participant_id: String) -> CmdResult<Study> {
    remove_participant(&state, &study_id, &participant_id)
}

fn remove_participant(state: &AppState, study_id: &str, participant_id: &str) -> CmdResult<Study> {
    // Only this study's interviews: another study (an imported copy) may use the same id.
    for p in state.store.list().into_iter().filter(|p| p.study_id.as_deref() == Some(study_id) && p.participant_ids.iter().any(|x| x == participant_id)) {
        state.store.update(&p.id, |p| p.participant_ids.retain(|x| x != participant_id)).map_err(err)?;
    }
    let (study, ()) = with_study(state, study_id, |s| s.participants.retain(|p| p.id != participant_id))?;
    Ok(study)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::Coding;

    #[test]
    fn older_studies_keep_the_language_model_only_where_it_was_used() {
        let root = std::env::temp_dir().join(format!("pt-model-use-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        // A study as an older version left it, with one interview holding these extras.
        let older = |name: &str, extras: Option<&str>| {
            let mut study = state.studies.create(name, Language::Nl).unwrap();
            assert_eq!(study.language_model, Some(false), "a new study starts without");
            study.language_model = None;
            state.studies.save(&mut study).unwrap();
            let mut p = state.store.create(name, Language::Nl).unwrap();
            p.study_id = Some(study.id.clone());
            state.store.save(&mut p).unwrap();
            if let Some(json) = extras {
                std::fs::write(state.store.dir(&p.id).unwrap().join(files::EXTRAS), json).unwrap();
            }
            (study.id, p.id)
        };
        let by_hand = older("hand", Some(r#"{"codings":[{"code":"A"}]}"#));
        let empty = older("empty", None);
        let logged = older("log", Some(r#"{"modelLog":[{"kind":"package"}]}"#));
        // Every code deleted in 1.0.0 left a line in the log, also when all coding was done by hand.
        let cleared = older("cleared", Some(r#"{"modelLog":[{"kind":"cleared","n":3}]}"#));
        let accepted = older("accepted", Some(r#"{"codings":[{"code":"A","origin":"model"}]}"#));
        let broken = older("broken", Some("{"));
        let before = state.studies.load(&by_hand.0).unwrap().updated_at;
        settle_model_use(&state);
        let now = |id: &str| state.studies.load(id).unwrap().language_model;
        assert_eq!(now(&by_hand.0), Some(false));
        assert_eq!(now(&empty.0), Some(false));
        assert_eq!(now(&logged.0), Some(true));
        assert_eq!(now(&cleared.0), Some(false));
        assert_eq!(now(&accepted.0), Some(true));
        assert_eq!(now(&broken.0), None, "not decided on what could not be read");
        assert_eq!(state.studies.load(&by_hand.0).unwrap().updated_at, before);
        // A choice made since is never overruled.
        with_study(&state, &logged.0, |s| s.language_model = Some(false)).unwrap();
        settle_model_use(&state);
        assert_eq!(now(&logged.0), Some(false));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// A ZIP from someone else can hold an extras.json made to exhaust the stack (serde_json before
    /// 1.0.157, RUSTSEC-2026-0650). It is read at every start, so the app could never open again.
    #[test]
    fn nested_json_in_a_shared_interview_does_not_crash_the_start() {
        let mut nested = "1".to_string();
        for _ in 0..400 {
            let text = format!("{}{nested}{}", "[".repeat(120), "]".repeat(120)).replace('\\', "\\u005c").replace('"', "\\u0022");
            nested = format!(r#"{{"$serde_json::private::RawValue":"{text}"}}"#);
        }
        let root = std::env::temp_dir().join(format!("pt-nested-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let mut study = state.studies.create("Shared", Language::Nl).unwrap();
        study.language_model = None;
        state.studies.save(&mut study).unwrap();
        let mut p = state.store.create("R01", Language::Nl).unwrap();
        p.study_id = Some(study.id.clone());
        state.store.save(&mut p).unwrap();
        std::fs::write(state.store.dir(&p.id).unwrap().join(files::EXTRAS), format!(r#"{{"modelLog":[{nested}]}}"#)).unwrap();
        drop(state);
        assert!(AppState::new(root.clone()).is_ok());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_codebook_over_the_limit_is_refused_not_cut_off() {
        let codes = |n: usize| (0..n).map(|i| Code { id: format!("c{i}"), name: format!("Code {i}"), ..Default::default() }).collect::<Vec<_>>();
        assert!(fits(None).is_ok());
        assert!(fits(Some(&codes(MAX_CODES))).is_ok());
        assert!(fits(Some(&codes(MAX_CODES + 1))).is_err());
        assert_eq!(clean_codes(codes(MAX_CODES)).len(), MAX_CODES);
    }

    #[test]
    fn an_interview_leaving_its_study_keeps_its_codes_and_the_pseudonym_rules() {
        let root = std::env::temp_dir().join(format!("pt-studies-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Interview", Language::Nl).unwrap();
        let dir = state.store.dir(&p.id).unwrap();

        let mut extras = ProjectExtras::default();
        let mut coding = Coding::default();
        coding.code = "sub1".into();
        extras.codings.push(coding);
        extras.anonymize.push(AnonymizeRule { find: "jan".into(), replace: "[mijn regel]".into() });
        pt_core::fsutil::write_json(&dir.join(files::EXTRAS), &extras).unwrap();

        let mut study = state.studies.create("Werkdruk", Language::Nl).unwrap();
        study.codes = vec![
            Code { id: "main1".into(), name: "Emoties".into(), ..Default::default() },
            Code { id: "sub1".into(), name: "Boosheid".into(), parent: "main1".into(), ..Default::default() },
            Code { id: "unused".into(), name: "Overig".into(), ..Default::default() },
        ];
        study.pseudonyms = vec![
            Pseudonym { find: "Jan".into(), replace: "[naam 1]".into() },
            Pseudonym { find: "Sanne Bakker".into(), replace: "[naam 2]".into() },
        ];
        preserve_from_study(&state, &study, &p.id).unwrap();

        let saved: ProjectExtras = pt_core::fsutil::read_json(&dir.join(files::EXTRAS)).unwrap();
        let ids: Vec<&str> = saved.codes.iter().map(|c| c.id.as_str()).collect();
        assert_eq!(ids, vec!["main1", "sub1"]);
        let rules: Vec<(&str, &str)> = saved.anonymize.iter().map(|r| (r.find.as_str(), r.replace.as_str())).collect();
        assert_eq!(rules, vec![("jan", "[mijn regel]"), ("Sanne Bakker", "[naam 2]")]);

        std::fs::write(dir.join(files::EXTRAS), "{").unwrap();
        assert!(preserve_from_study(&state, &study, &p.id).is_err());
        assert_eq!(std::fs::read_to_string(dir.join(files::EXTRAS)).unwrap(), "{");

        let _ = std::fs::remove_dir_all(&root);
    }

    /// Deleting only the study took its pseudonym list along: the kept interviews then exported
    /// real names, with nothing left to pseudonymise them with.
    #[test]
    fn interviews_kept_when_their_study_is_deleted_keep_its_pseudonyms() {
        let root = std::env::temp_dir().join(format!("pt-studies-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let mut study = state.studies.create("Werkdruk", Language::Nl).unwrap();
        study.pseudonyms = vec![Pseudonym { find: "Sanne Bakker".into(), replace: "[naam 1]".into() }];
        state.studies.save(&mut study).unwrap();
        let mut p = state.store.create("R01", Language::Nl).unwrap();
        p.study_id = Some(study.id.clone());
        state.store.save(&mut p).unwrap();

        remove_study(&state, &study.id, false).unwrap();
        assert!(state.studies.load(&study.id).is_err());
        assert_eq!(state.store.load(&p.id).unwrap().study_id, None);
        let extras = std::fs::read_to_string(state.store.dir(&p.id).unwrap().join(files::EXTRAS)).unwrap_or_default();
        assert!(extras.contains("Sanne Bakker") && extras.contains("[naam 1]"), "the rules are gone: {extras:?}");

        let _ = std::fs::remove_dir_all(&root);
    }

    /// Coding openly in fifteen interviews makes hundreds of codes, and every pseudonym of a large
    /// study is a rule. Past 500 the last ones were left out without a word: their passages stayed
    /// behind without a code, and their names went into the next export.
    #[test]
    fn a_large_codebook_and_rule_list_are_kept_whole() {
        let mut study = Study::default();
        let codes: Vec<Code> = (0..700).map(|i| Code { id: format!("c{i}"), name: format!("Code {i}"), ..Default::default() }).collect();
        set_codes(&mut study, Some(codes), None);
        assert_eq!(study.codes.len(), 700);
        let rules = (0..700).map(|i| Pseudonym { find: format!("Naam{i}"), replace: format!("[naam {i}]") }).collect();
        assert_eq!(clean_rules(rules).len(), 700);
    }

    /// A study imported as a copy (before 1.0) kept its participants' ids: deleting a participant
    /// in one study unlinked the interviews of the other.
    #[test]
    fn deleting_a_participant_leaves_other_studies_alone() {
        let root = std::env::temp_dir().join(format!("pt-studies-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let mut one = state.studies.create("Werkdruk", Language::Nl).unwrap();
        let participant = one.add_participant();
        state.studies.save(&mut one).unwrap();
        let mut copy = one.clone();
        copy.id = pt_core::study::new_id();
        state.studies.save(&mut copy).unwrap();
        let mut here = state.store.create("R01", Language::Nl).unwrap();
        let mut there = state.store.create("R01 (copy)", Language::Nl).unwrap();
        for (p, s) in [(&mut here, &one), (&mut there, &copy)] {
            p.study_id = Some(s.id.clone());
            p.participant_ids = vec![participant.clone()];
            state.store.save(p).unwrap();
        }

        let study = remove_participant(&state, &one.id, &participant).unwrap();
        assert!(study.participants.is_empty());
        assert!(state.store.load(&here.id).unwrap().participant_ids.is_empty());
        assert_eq!(state.store.load(&there.id).unwrap().participant_ids, vec![participant]);
        assert_eq!(state.studies.load(&copy.id).unwrap().participants.len(), 1);

        let _ = std::fs::remove_dir_all(&root);
    }

    /// The study file went first and the first failing interview stopped the rest: interviews
    /// were left pointing to a study that was gone. Now every interview is handled, and the study
    /// stays when one of them could not be.
    #[test]
    fn a_study_is_deleted_only_after_all_its_interviews() {
        let root = std::env::temp_dir().join(format!("pt-studies-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let study = state.studies.create("Werkdruk", Language::Nl).unwrap();
        let mut good = state.store.create("R01", Language::Nl).unwrap();
        good.study_id = Some(study.id.clone());
        state.store.save(&mut good).unwrap();
        // A damaged interview that cannot be deleted (its file names an impossible id), listed
        // first (changed last).
        let mut bad = state.store.create("R02", Language::Nl).unwrap();
        let bad_dir = state.store.dir(&bad.id).unwrap();
        bad.id = "not a valid id".into();
        bad.study_id = Some(study.id.clone());
        bad.updated_at = good.updated_at + 1000;
        pt_core::fsutil::write_json(&bad_dir.join(files::PROJECT), &bad).unwrap();

        let e = remove_study(&state, &study.id, true).unwrap_err();
        assert!(e.contains("R02"), "{e}");
        assert!(state.store.load(&good.id).is_err(), "the other interview was still deleted");
        assert!(state.studies.load(&study.id).is_ok(), "the study stays while an interview is in it");

        // Once nothing fails, the study goes.
        std::fs::remove_dir_all(&bad_dir).unwrap();
        remove_study(&state, &study.id, true).unwrap();
        assert!(state.studies.load(&study.id).is_err());

        let _ = std::fs::remove_dir_all(&root);
    }
}
