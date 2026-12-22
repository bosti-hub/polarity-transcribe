//! Study-wide coding changes. A single undo journal lives only until the last write succeeds.
//! Deleting it commits the edit. A crash before that point always means rollback.
use crate::commands::{read_extras, Coding, ProjectExtras, Proposal};
use crate::state::AppState;
use anyhow::{ensure, Context, Result};
use pt_core::fsutil::{read_json, write_atomic, write_json};
use pt_core::project::files;
use pt_core::study::{Code, CodebookEvent, Study};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

const JOURNAL: &str = "pending-coding-edit.json";
/// How the name of a journal starts that was set aside to open the app without restoring it.
const SET_ASIDE: &str = "coding-edit-not-restored-";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Fields {
    codings: Vec<Coding>,
    proposals: Vec<Proposal>,
    model_log: Vec<serde_json::Value>,
}

#[derive(Deserialize)]
struct Change {
    id: String,
    before: Fields,
    after: Option<Fields>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Edit {
    id: String,
    expected: Vec<Code>,
    codes: Vec<Code>,
    event: Option<CodebookEvent>,
    interviews: Vec<Change>,
}

// Raw originals preserve even fields a newer version may have added. Never store arbitrary paths.
#[derive(Serialize, Deserialize)]
struct Backup {
    study: String,
    interviews: Vec<(String, String)>,
}

// If rollback itself failed (e.g. a full disk), no newer edits may be lost on restart.
pub fn check_pending(state: &AppState) -> Result<(), String> {
    match state.data_dir.join(JOURNAL).try_exists() {
        Ok(false) => Ok(()),
        _ => Err("Coding recovery pending. Check disk space and restart Polarity Transcribe.".into()),
    }
}

/// Whether a study-wide change was interrupted and not restored yet.
pub fn is_pending(data_dir: &Path) -> bool {
    data_dir.join(JOURNAL).exists()
}

/// Keep the journal under another name, so the app can open without restoring it. Only when the
/// researcher chooses that: some interviews may then have the new codes and others the old ones.
pub fn set_aside(data_dir: &Path) -> Result<PathBuf> {
    let kept = data_dir.join(format!("{SET_ASIDE}{}.json", pt_core::fsutil::now_ms()));
    fs::rename(data_dir.join(JOURNAL), &kept)?;
    Ok(kept)
}

/// Take a deleted interview, or everything of a deleted study, out of the journals set aside:
/// they hold its codings, quotes and pseudonym rules, and deleting leaves nothing of it behind.
pub fn forget(data_dir: &Path, id: &str) -> Result<()> {
    for entry in fs::read_dir(data_dir)?.flatten() {
        let path = entry.path();
        if !entry.file_name().to_string_lossy().starts_with(SET_ASIDE) {
            continue;
        }
        let bytes = fs::read(&path)?;
        if !bytes.windows(id.len()).any(|w| w == id.as_bytes()) {
            continue;
        }
        // One that cannot be read cannot be taken apart either.
        let rest = serde_json::from_slice::<Backup>(&bytes).ok().and_then(|mut b| {
            let study = serde_json::from_str::<Study>(&b.study).ok()?;
            b.interviews.retain(|(interview, _)| interview != id);
            (study.id != id && !b.interviews.is_empty()).then_some(b)
        });
        match rest {
            Some(b) => write_json(&path, &b)?,
            None => fs::remove_file(&path)?,
        }
    }
    Ok(())
}

pub fn recover(state: &AppState) -> Result<()> {
    let path = state.data_dir.join(JOURNAL);
    if !path.try_exists()? {
        return Ok(());
    }
    let backup: Backup = read_json(&path)?;
    let study: Study = serde_json::from_str(&backup.study)?;
    let study_path = state.studies.path(&study.id)?;
    // An interview whose folder was removed outside the app has nothing left to restore; it must
    // not keep the others, or the app itself, from opening.
    let mut interviews = vec![];
    for (id, original) in backup.interviews {
        if state.store.dir(&id)?.join(files::PROJECT).try_exists()? {
            interviews.push((id, original));
        }
    }
    // Validate the entire journal before restoring anything. Repeating recovery is safe.
    for (id, original) in &interviews {
        ensure!(state.store.load(id)?.study_id.as_deref() == Some(&study.id), "Interview changed study during recovery");
        serde_json::from_str::<ProjectExtras>(original)?;
    }
    for (id, original) in interviews {
        let dest = state.store.dir(&id)?.join(files::EXTRAS);
        if fs::read(&dest).ok().as_deref() != Some(original.as_bytes()) {
            write_atomic(&dest, original.as_bytes())?;
        }
    }
    if fs::read(&study_path).ok().as_deref() != Some(backup.study.as_bytes()) {
        write_atomic(&study_path, backup.study.as_bytes())?;
    }
    fs::remove_file(path)?;
    Ok(())
}

#[tauri::command(async)]
pub fn apply_coding_edit(state: tauri::State<'_, AppState>, edit: Edit) -> Result<Study, String> {
    apply(&state, edit, |path, data| write_atomic(path, data)).map_err(crate::commands::err)
}

fn apply(state: &AppState, mut edit: Edit, mut write: impl FnMut(&Path, &[u8]) -> Result<()>) -> Result<Study> {
    let _study = state.study_lock.lock().unwrap();
    let journal = state.data_dir.join(JOURNAL);
    check_pending(state).map_err(anyhow::Error::msg)?;
    let mut study = state.studies.load(&edit.id)?;
    ensure!(study.id == edit.id, "Study ID mismatch");
    // The interface shows a code as typed (a name can be longer than is kept): compared as stored.
    edit.expected = crate::studies::clean_codes(edit.expected);
    pt_core::study::stamp_codes(&study.codes, &mut edit.expected, 0);
    ensure!(study.codes == edit.expected, "Codebook changed. Reopen the study and try again.");
    let ids: BTreeSet<_> = edit.interviews.iter().map(|c| c.id.clone()).collect();
    ensure!(ids.len() == edit.interviews.len(), "Duplicate interview");
    // update_project can hold a project lock while requesting the study lock. Never wait here.
    let locks: Vec<_> = ids.iter().map(|id| state.store.lock(id)).collect();
    let _guards = locks.iter().map(|l| l.try_lock().map_err(|_| anyhow::anyhow!("Interview busy. Try again."))).collect::<Result<Vec<_>>>()?;
    let mut actual = BTreeSet::new();
    // Store::list is deliberately forgiving for the library; edits cannot silently skip a file.
    for entry in fs::read_dir(state.store.root())? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() || !entry.path().join(files::PROJECT).try_exists()? {
            continue;
        }
        let id = entry.file_name().to_string_lossy().to_string();
        let p = state.store.load(&id)?;
        if !p.batch && p.study_id.as_deref() == Some(&edit.id) {
            ensure!(p.id == id, "Interview ID mismatch");
            actual.insert(id);
        }
    }
    ensure!(ids == actual, "The interviews changed. Reopen the study and try again.");
    let study_path = state.studies.path(&edit.id)?;
    let mut backup = Backup { study: fs::read_to_string(&study_path)?, interviews: vec![] };
    let mut writes: Vec<(PathBuf, Vec<u8>)> = vec![];
    let removed: BTreeSet<_> = study.codes.iter().filter(|old| !edit.codes.iter().any(|c| c.id == old.id)).map(|c| &c.id).collect();
    for change in edit.interviews {
        let path = state.store.dir(&change.id)?.join(files::EXTRAS);
        let mut current = read_extras(&path).map_err(anyhow::Error::msg).with_context(|| format!("Interview {}", change.id))?;
        let old = change.before;
        ensure!(current.codings == old.codings && current.proposals == old.proposals && current.model_log == old.model_log,
            "Coding changed. Reopen the study and try again.");
        if let Some(after) = change.after {
            current.codings = after.codings;
            current.proposals = after.proposals;
            current.model_log = after.model_log;
            backup.interviews.push((change.id, fs::read_to_string(&path)?));
            writes.push((path, serde_json::to_vec_pretty(&current)?));
        }
        ensure!(!current.codings.iter().any(|c| removed.contains(&c.code)) && !current.proposals.iter().any(|p| removed.contains(&p.code)),
            "A removed code is still in use");
    }
    if edit.codes != study.codes || edit.event.is_some() {
        let count = edit.codes.len();
        crate::studies::set_codes(&mut study, Some(edit.codes), edit.event);
        ensure!(study.codes.len() == count, "Invalid or oversized codebook");
        study.updated_at = pt_core::fsutil::now_ms();
        writes.push((study_path, serde_json::to_vec_pretty(&study)?));
    }
    if writes.is_empty() {
        return Ok(study);
    }
    write_json(&journal, &backup)?;
    let result = (|| -> Result<()> {
        for (path, data) in writes {
            write(&path, &data)?;
        }
        fs::remove_file(&journal)?;
        Ok(())
    })();
    if let Err(error) = result {
        recover(state).with_context(|| format!("Save failed ({error}). Recovery pending. Restart the app before continuing."))?;
        return Err(error.context("Save failed. Original files restored."));
    }
    Ok(study)
}

#[cfg(test)]
mod tests {
    use super::*;
    use pt_core::asr::Language;
    use serde_json::json;

    struct Fixture {
        root: PathBuf,
        state: AppState,
        study: Study,
        ids: Vec<String>,
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.root);
        }
    }

    impl Fixture {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!("pt-edit-{}", pt_core::study::new_id()));
            let state = AppState::new(root.clone()).unwrap();
            let mut study = state.studies.create("Study", Language::Nl).unwrap();
            study.codes = vec!["A", "B"].into_iter().map(|name| Code {
                id: name.into(), name: name.into(), ..Default::default()
            }).collect();
            state.studies.save(&mut study).unwrap();
            let mut ids = vec![];
            for _ in 0..3 {
                let mut p = state.store.create("Test", Language::Nl).unwrap();
                p.study_id = Some(study.id.clone());
                state.store.save(&mut p).unwrap();
                let path = state.store.dir(&p.id).unwrap().join(files::EXTRAS);
                fs::write(path, r#"{"codings":[{"code":"A"}],"quotes":[{"text":"keep"}]}"#).unwrap();
                ids.push(p.id);
            }
            Self { root, state, study, ids }
        }

        fn edit(&self) -> Edit {
            let rows: Vec<_> = self.ids.iter().map(|id| json!({
                "id": id, "before": {"codings":[{"code":"A"}],"proposals":[],"modelLog":[]},
                "after":{"codings":[{"code":"B"}],"proposals":[],"modelLog":[]}
            })).collect();
            serde_json::from_value(json!({
                "id": self.study.id, "expected": self.study.codes, "codes":[self.study.codes[1]],
                "event":{"kind":"merged"}, "interviews":rows
            })).unwrap()
        }

        fn files(&self) -> Vec<Vec<u8>> {
            let mut data = vec![fs::read(self.state.studies.path(&self.study.id).unwrap()).unwrap()];
            for id in &self.ids {
                data.push(fs::read(self.state.store.dir(id).unwrap().join(files::EXTRAS)).unwrap());
            }
            data
        }
    }

    #[test]
    fn commits_all_rows_and_log_then_undo_checks_for_newer_coding() {
        let f = Fixture::new();
        let saved = apply(&f.state, f.edit(), write_atomic).unwrap();
        assert_eq!(saved.codes.len(), 1);
        assert_eq!(saved.codebook_log.last().unwrap().kind, "merged");
        assert!(!f.root.join(JOURNAL).exists());
        for id in &f.ids {
            let ex = read_extras(&f.state.store.dir(id).unwrap().join(files::EXTRAS)).unwrap();
            assert_eq!(ex.codings[0].code, "B");
            assert_eq!(serde_json::to_value(ex).unwrap()["quotes"][0]["text"], "keep");
        }
        let undo = || {
            let mut edit = f.edit();
            edit.expected = saved.codes.clone();
            edit.codes = f.study.codes.clone();
            for row in &mut edit.interviews {
                std::mem::swap(&mut row.before, row.after.as_mut().unwrap());
            }
            edit.event.as_mut().unwrap().kind = "undone".into();
            edit
        };
        let path = f.state.store.dir(&f.ids[1]).unwrap().join(files::EXTRAS);
        let original = fs::read(&path).unwrap();
        fs::write(&path, "{}").unwrap();
        let changed = f.files();
        assert!(apply(&f.state, undo(), write_atomic).is_err());
        assert_eq!(f.files(), changed);
        fs::write(&path, original).unwrap();
        let restored = apply(&f.state, undo(), write_atomic).unwrap();
        assert_eq!(restored.codes, f.study.codes);
        assert_eq!(restored.codebook_log.last().unwrap().kind, "undone");
        assert!(apply(&f.state, f.edit(), write_atomic).is_ok());
    }

    #[test]
    fn a_code_the_store_shortened_does_not_block_a_change() {
        let f = Fixture::new();
        // The editor keeps showing a code as typed; the study keeps at most 120 characters of a name.
        let typed = "in vivo ".repeat(20);
        let (_, ()) = crate::studies::with_study(&f.state, &f.study.id, |s| {
            let mut codes = s.codes.clone();
            codes[1].name = typed.trim().into();
            crate::studies::set_codes(s, Some(codes), None);
        })
        .unwrap();
        let mut edit = f.edit();
        edit.expected[1].name = typed.trim().into();
        edit.codes[0].name = typed.trim().into();
        let saved = apply(&f.state, edit, write_atomic).unwrap();
        assert_eq!(saved.codes.len(), 1);
        assert_eq!(saved.codes[0].name.chars().count(), 120);
        // A codebook that really is another one is still refused.
        let mut other = f.edit();
        other.expected[1].name = "Something else".into();
        assert!(apply(&f.state, other, write_atomic).is_err());
    }

    #[test]
    fn failure_at_each_write_restores_exact_originals() {
        for failed in 1..=4 {
            let f = Fixture::new();
            let original = f.files();
            let mut n = 0;
            let result = apply(&f.state, f.edit(), |path, bytes| {
                n += 1;
                ensure!(n != failed, "disk full");
                write_atomic(path, bytes)
            });
            assert!(result.is_err());
            assert_eq!(n, failed);
            assert_eq!(f.files(), original);
            assert!(!f.root.join(JOURNAL).exists());
        }
    }

    #[test]
    fn restart_rolls_back_after_any_interruption_including_last_write() {
        for stop in 1..=4 {
            let f = Fixture::new();
            let original = f.files();
            let mut n = 0;
            let crash = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                let _ = apply(&f.state, f.edit(), |path, bytes| {
                    write_atomic(path, bytes)?;
                    n += 1;
                    assert_ne!(n, stop, "interrupted");
                    Ok(())
                });
            }));
            assert!(crash.is_err());
            assert!(f.root.join(JOURNAL).exists());
            assert_ne!(original, f.files());
            AppState::new(f.root.clone()).unwrap();
            assert_eq!(original, f.files());
            assert!(!f.root.join(JOURNAL).exists());
            AppState::new(f.root.clone()).unwrap();
            assert_eq!(original, f.files());
        }
    }

    #[test]
    fn missing_duplicate_stale_busy_or_corrupt_inputs_never_start_writing() {
        let f = Fixture::new();
        let check = |edit| {
            let original = f.files();
            assert!(apply(&f.state, edit, |_, _| panic!("unexpected write")).is_err());
            assert_eq!(f.files(), original);
            assert!(!f.root.join(JOURNAL).exists());
        };
        let mut edit = f.edit();
        edit.interviews.pop();
        check(edit);
        let mut edit = f.edit();
        edit.interviews[1].id = f.ids[0].clone();
        check(edit);
        let mut edit = f.edit();
        edit.expected.clear();
        check(edit);
        let mut edit = f.edit();
        edit.interviews[0].after = None;
        check(edit);
        let lock = f.state.store.lock(&f.ids[2]);
        let guard = lock.lock().unwrap();
        check(f.edit());
        drop(guard);
        fs::write(f.state.store.dir(&f.ids[2]).unwrap().join(files::EXTRAS), "{").unwrap();
        check(f.edit());
    }

    #[test]
    fn failed_recovery_retains_journal_until_the_next_start() {
        let f = Fixture::new();
        let original = f.files();
        let path = f.state.store.dir(&f.ids[1]).unwrap().join(files::EXTRAS);
        let mut count = 0;
        let result = apply(&f.state, f.edit(), |dest, data| {
            count += 1;
            if count == 2 {
                fs::remove_file(dest)?;
                fs::create_dir(dest)?;
                anyhow::bail!("unavailable file");
            }
            write_atomic(dest, data)
        });
        assert!(result.is_err());
        assert!(check_pending(&f.state).is_err());
        assert!(AppState::new(f.root.clone()).is_err());
        fs::remove_dir(&path).unwrap();
        AppState::new(f.root.clone()).unwrap();
        assert_eq!(f.files(), original);
        assert!(check_pending(&f.state).is_ok());
    }

    #[test]
    fn broken_journal_is_preserved_and_prevents_startup() {
        let f = Fixture::new();
        let original = f.files();
        fs::write(f.root.join(JOURNAL), "{").unwrap();
        assert!(check_pending(&f.state).is_err());
        assert!(crate::studies::with_study(&f.state, &f.study.id, |_| ()).is_err());
        assert!(AppState::new(f.root.clone()).is_err());
        assert_eq!(original, f.files());
        assert!(f.root.join(JOURNAL).exists());
        // The researcher can open the app anyway; the journal is kept under another name.
        let kept = set_aside(&f.root).unwrap();
        assert!(!is_pending(&f.root));
        assert_eq!(fs::read_to_string(kept).unwrap(), "{");
        AppState::new(f.root.clone()).unwrap();
        assert_eq!(original, f.files());
    }

    /// "Open anyway" keeps the journal, with the codings, quotes and pseudonym rules of every
    /// interview in it: deleting an interview or the study left those behind.
    #[test]
    fn deleting_leaves_nothing_in_a_journal_that_was_set_aside() {
        let f = Fixture::new();
        let journal = |quote: &str| {
            let study = fs::read_to_string(f.state.studies.path(&f.study.id).unwrap()).unwrap();
            let interviews = f.ids.iter().map(|id| (id.clone(), format!(r#"{{"quotes":[{{"text":"{quote} {id}"}}]}}"#))).collect();
            write_json(&f.root.join(JOURNAL), &Backup { study, interviews }).unwrap();
            set_aside(&f.root).unwrap()
        };
        let kept = journal("said by");
        crate::commands::delete_project_files(&f.state, &f.ids[0]).unwrap();
        let text = fs::read_to_string(&kept).unwrap();
        assert!(!text.contains(&f.ids[0]), "the deleted interview is gone from it");
        assert!(text.contains(&f.ids[1]) && text.contains(&f.ids[2]), "the others are still there");
        crate::studies::remove_study(&f.state, &f.study.id, false).unwrap();
        assert!(!kept.exists());
        // A damaged one cannot be taken apart: it goes when it names the interview.
        fs::write(f.root.join(JOURNAL), format!(r#"{{"study":"","interviews":[["{}","#, f.ids[1])).unwrap();
        let kept = set_aside(&f.root).unwrap();
        crate::commands::delete_project_files(&f.state, &f.ids[2]).unwrap();
        assert!(kept.exists());
        crate::commands::delete_project_files(&f.state, &f.ids[1]).unwrap();
        assert!(!kept.exists());
    }

    #[test]
    fn an_interview_removed_outside_the_app_does_not_block_recovery() {
        let f = Fixture::new();
        let original = f.files();
        let crash = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let mut n = 0;
            let _ = apply(&f.state, f.edit(), |path, bytes| {
                write_atomic(path, bytes)?;
                n += 1;
                assert_ne!(n, 3, "interrupted");
                Ok(())
            });
        }));
        assert!(crash.is_err());
        fs::remove_dir_all(f.state.store.dir(&f.ids[1]).unwrap()).unwrap();
        AppState::new(f.root.clone()).unwrap();
        assert!(!is_pending(&f.root));
        assert!(!f.state.store.dir(&f.ids[1]).unwrap().exists());
        for i in [0, 2] {
            assert_eq!(fs::read(f.state.store.dir(&f.ids[i]).unwrap().join(files::EXTRAS)).unwrap(), original[i + 1]);
        }
    }
}
