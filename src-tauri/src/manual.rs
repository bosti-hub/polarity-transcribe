//! Transcripts made outside the app (typed by hand, or corrected in Word): imported as an
//! interview without audio, or linked to the recording ("sync"). Linking runs the normal
//! transcription and then puts the researcher's own words on the recogniser's clock; that last
//! step happens in the interface (src/lib/manual.ts). Until then the researcher's text waits in
//! `manual.json` next to the transcript, so the transcription cannot overwrite it. Once linked,
//! the file is only a marker without the text (the text is in the transcript then).

use crate::commands::{err, new_project, view, CmdResult, ProjectView};
use crate::state::AppState;
use pt_core::asr::Language;
use pt_core::project::{files, Status};
use pt_core::transcript::Transcript;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::State;

pub const MANUAL: &str = "manual.json";

/// The researcher's own text, and whether it still has to be put on the recording's clock.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manual {
    /// The text to link. Not kept once linked: a copy of it as it was then would keep a passage
    /// deleted or a name replaced since.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transcript: Option<Transcript>,
    /// True until the text has been linked to the transcription that followed it.
    pub pending: bool,
    /// Set while the link is being saved: the interview's extras with the codings moved to the
    /// recording's times (`transcript` has those times too then). A link cut short there is finished
    /// with these; moving the codings a second time would put them somewhere else.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extras: Option<serde_json::Value>,
}

impl Manual {
    /// The marker of a text that was linked.
    pub fn linked() -> Self {
        Self { transcript: None, pending: false, extras: None }
    }
}

/// Write an interview's `manual.json`: the text only while it waits to be linked, else the marker.
pub fn write_manual(dir: &Path, mut manual: Manual) -> Result<(), String> {
    if !manual.pending {
        manual = Manual::linked();
    } else if manual.transcript.is_none() {
        return Err("there is no text to link".into());
    }
    pt_core::fsutil::write_json(&dir.join(MANUAL), &manual).map_err(err)?;
    if !manual.pending {
        drop_backup(dir);
    }
    Ok(())
}

/// Transcribing keeps the transcript it replaces as a backup. Here that is the researcher's own
/// text, which is in the transcript again once it is linked: like the copy in `manual.json`, the
/// backup would keep a passage deleted or a name replaced since.
fn drop_backup(dir: &Path) {
    let _ = std::fs::remove_file(dir.join(files::TRANSCRIPT_BACKUP));
}

/// An interview's `manual.json`, if it has one. One that was linked but still holds its text
/// (written by an older version) is made a marker on the way, and a backup of that text goes.
pub fn read_manual(dir: &Path) -> Result<Option<Manual>, String> {
    let path = dir.join(MANUAL);
    if !path.exists() {
        return Ok(None);
    }
    let manual: Manual = pt_core::fsutil::read_json(&path).map_err(err)?;
    if manual.pending {
        return Ok(Some(manual));
    }
    drop_backup(dir);
    if manual.transcript.is_none() {
        return Ok(Some(manual));
    }
    let marker = Manual::linked();
    pt_core::fsutil::write_json(&path, &marker).map_err(err)?;
    Ok(Some(marker))
}

#[tauri::command]
pub fn load_manual(state: State<'_, AppState>, id: String) -> CmdResult<Option<Manual>> {
    let dir = state.store.dir(&id).map_err(err)?;
    read_manual(&dir)
}

#[tauri::command]
pub fn save_manual(state: State<'_, AppState>, id: String, manual: Manual) -> CmdResult<()> {
    let dir = state.store.dir(&id).map_err(err)?;
    write_manual(&dir, manual)
}

/// A new interview holding a transcript without audio, ready to read, edit and code.
/// Off the main thread (`async`): it waits for the study lock.
#[tauri::command(async)]
pub fn import_text_project(
    state: State<'_, AppState>,
    name: String,
    language: Language,
    study_id: Option<String>,
    transcript: Transcript,
    notes: String,
) -> CmdResult<ProjectView> {
    let mut p = new_project(&state, &name, language, study_id.as_deref(), false)?;
    let dir = state.store.dir(&p.id).map_err(err)?;
    pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript).map_err(err)?;
    p.status = Status::Ready;
    p.duration = transcript.duration;
    p.notes = notes;
    state.store.save(&mut p).map_err(err)?;
    view(&state, p)
}

/// The bytes of a file the researcher picked (a transcript or a REFI-QDA project to import).
#[tauri::command]
pub fn read_file_bytes(path: String) -> CmdResult<tauri::ipc::Response> {
    let bytes = std::fs::read(&path).map_err(|e| format!("{path}: {e}"))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Before a transcription: when the interview's text was already linked once (and edited since),
/// that text becomes the text to link again, so transcribing anew never replaces it. Returns
/// whether it did.
pub fn before_transcribe(dir: &Path) -> bool {
    let Ok(Some(mut manual)) = read_manual(dir) else { return false };
    if manual.pending {
        // Not linked yet: the transcript file may be the recogniser's, not the researcher's. The
        // codings of a link cut short go with its text.
        if let Some(extras) = manual.extras.take() {
            if pt_core::fsutil::write_json(&dir.join(files::EXTRAS), &extras).is_ok() {
                let _ = write_manual(dir, manual);
            }
        }
        return false;
    }
    let Ok(current) = pt_core::fsutil::read_json::<Transcript>(&dir.join(files::TRANSCRIPT)) else { return false };
    write_manual(dir, Manual { transcript: Some(current), pending: true, extras: None }).is_ok()
}

/// The text of an interview as it was before a corrected version was read in, so that can be undone.
/// Stays next to the transcript only: a shared project does not take it along (see share.rs).
pub const BEFORE_IMPORT: &str = "before-import.json";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BeforeImport {
    transcript: Transcript,
    manual: Option<Manual>,
}

/// Keeps the current text (and the researcher's text waiting to be linked, if any) aside.
pub fn keep_before_import(dir: &Path) -> Result<(), String> {
    let transcript: Transcript = pt_core::fsutil::read_json(&dir.join(files::TRANSCRIPT)).map_err(err)?;
    let manual = read_manual(dir).ok().flatten();
    pt_core::fsutil::write_json(&dir.join(BEFORE_IMPORT), &BeforeImport { transcript, manual }).map_err(err)
}

/// Puts the text kept aside back; false when there is none.
pub fn restore_before_import(dir: &Path) -> Result<bool, String> {
    let path = dir.join(BEFORE_IMPORT);
    if !path.exists() {
        return Ok(false);
    }
    let kept: BeforeImport = pt_core::fsutil::read_json(&path).map_err(err)?;
    pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &kept.transcript).map_err(err)?;
    match kept.manual {
        Some(m) => write_manual(dir, m)?,
        None => {
            let _ = std::fs::remove_file(dir.join(MANUAL));
        }
    }
    std::fs::remove_file(&path).map_err(|e| err(e.into()))?;
    Ok(true)
}

/// Before a corrected version replaces the text: keep the current one aside.
#[tauri::command]
pub fn save_before_import(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    let dir = state.store.dir(&id).map_err(err)?;
    keep_before_import(&dir)
}

/// Undo reading in a corrected version: the text from before it comes back.
#[tauri::command]
pub fn undo_import(state: State<'_, AppState>, id: String) -> CmdResult<bool> {
    let dir = state.store.dir(&id).map_err(err)?;
    restore_before_import(&dir)
}

/// Whether the text from before a corrected version was read in is still kept.
#[tauri::command]
pub fn has_before_import(state: State<'_, AppState>, id: String) -> CmdResult<bool> {
    let dir = state.store.dir(&id).map_err(err)?;
    Ok(dir.join(BEFORE_IMPORT).is_file())
}

#[cfg(test)]
mod tests {
    use super::*;
    use pt_core::transcript::Transcript;

    fn transcript(word: &str) -> Transcript {
        serde_json::from_value(serde_json::json!({
            "version": 1, "language": "nl", "duration": 1.0,
            "speakers": [{ "id": "S1", "name": "I" }],
            "paragraphs": [{ "id": "a", "speaker": "S1", "start": 0.0, "end": 1.0, "items": [{ "k": "w", "t": word, "s": 0.0, "e": 0.5, "c": 1.0 }] }]
        }))
        .unwrap()
    }

    fn word(t: &Transcript) -> String {
        serde_json::to_value(t).unwrap()["paragraphs"][0]["items"][0]["t"].as_str().unwrap().to_string()
    }

    #[test]
    fn transcribing_again_keeps_the_researchers_text() {
        let dir = std::env::temp_dir().join(format!("pt-manual-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Linked before, then edited: the edited transcript becomes the text to link again.
        pt_core::fsutil::write_json(&dir.join(MANUAL), &Manual { transcript: Some(transcript("typed")), pending: false, extras: None }).unwrap();
        pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript("edited")).unwrap();
        before_transcribe(&dir);
        let m: Manual = pt_core::fsutil::read_json(&dir.join(MANUAL)).unwrap();
        assert!(m.pending);
        assert_eq!(word(m.transcript.as_ref().unwrap()), "edited");
        // Stopped halfway (jobs.rs) that is undone, and starting again does the same once more.
        write_manual(&dir, Manual::linked()).unwrap();
        assert!(before_transcribe(&dir));
        // Not linked yet: the transcript file is the recogniser's, so the researcher's text stays.
        pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript("recognised")).unwrap();
        before_transcribe(&dir);
        let m: Manual = pt_core::fsutil::read_json(&dir.join(MANUAL)).unwrap();
        assert_eq!(word(m.transcript.as_ref().unwrap()), "edited");
        // A link cut short while it was saved: its codings go with the text into the next link.
        let extras = serde_json::json!({ "codings": [{ "code": "A", "s": 12.0 }] });
        write_manual(&dir, Manual { transcript: m.transcript, pending: true, extras: Some(extras.clone()) }).unwrap();
        assert!(!before_transcribe(&dir));
        assert!(read_manual(&dir).unwrap().unwrap().extras.is_none());
        assert_eq!(pt_core::fsutil::read_json::<serde_json::Value>(&dir.join(files::EXTRAS)).unwrap(), extras);
        // No text of the researcher's own: nothing happens.
        std::fs::remove_file(dir.join(MANUAL)).unwrap();
        before_transcribe(&dir);
        assert!(!dir.join(MANUAL).exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// After linking, manual.json used to keep the text as it was then: a passage the researcher
    /// deleted later, or a name replaced since, stayed in it (and went along in a shared ZIP).
    #[test]
    fn a_linked_text_is_not_kept() {
        let dir = std::env::temp_dir().join(format!("pt-manual-marker-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let on_disk = || std::fs::read_to_string(dir.join(MANUAL)).unwrap();
        // Waiting to be linked: the text is kept.
        write_manual(&dir, Manual { transcript: Some(transcript("Petra")), pending: true, extras: None }).unwrap();
        assert!(on_disk().contains("Petra"));
        // Linked (the editor, a corrected version read in, a recording removed): only the marker.
        write_manual(&dir, Manual { transcript: Some(transcript("Petra")), pending: false, extras: None }).unwrap();
        assert!(!on_disk().contains("Petra"));
        let m = read_manual(&dir).unwrap().unwrap();
        assert!(!m.pending && m.transcript.is_none());
        // A marker cannot wait for a link: there is no text to link.
        assert!(write_manual(&dir, Manual { transcript: None, pending: true, extras: None }).is_err());
        // Transcribing kept the typed text as a backup too: gone once it is linked, and one an
        // older version left goes when the interview is opened.
        let backup = dir.join(files::TRANSCRIPT_BACKUP);
        std::fs::write(&backup, "Petra").unwrap();
        write_manual(&dir, Manual { transcript: Some(transcript("Petra")), pending: true, extras: None }).unwrap();
        assert!(read_manual(&dir).unwrap().unwrap().pending && backup.exists(), "not linked yet");
        write_manual(&dir, Manual { transcript: Some(transcript("Petra")), pending: false, extras: None }).unwrap();
        assert!(!backup.exists());
        std::fs::write(&backup, "Petra").unwrap();
        read_manual(&dir).unwrap();
        assert!(!backup.exists());
        // Written by an older version: the text goes when the file is read.
        pt_core::fsutil::write_json(&dir.join(MANUAL), &serde_json::json!({ "transcript": transcript("Petra"), "pending": false })).unwrap();
        assert!(read_manual(&dir).unwrap().unwrap().transcript.is_none());
        assert!(!on_disk().contains("Petra"));
        // Transcribing again still links the transcript as it is now.
        pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript("edited")).unwrap();
        before_transcribe(&dir);
        let m = read_manual(&dir).unwrap().unwrap();
        assert!(m.pending);
        assert_eq!(word(m.transcript.as_ref().unwrap()), "edited");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_corrected_version_can_be_undone() {
        let dir = std::env::temp_dir().join(format!("pt-before-import-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript("recognised")).unwrap();
        assert!(!restore_before_import(&dir).unwrap(), "nothing kept yet");
        keep_before_import(&dir).unwrap();
        // The corrected version replaces the text and becomes the researcher's own.
        pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), &transcript("corrected")).unwrap();
        pt_core::fsutil::write_json(&dir.join(MANUAL), &Manual { transcript: Some(transcript("corrected")), pending: false, extras: None }).unwrap();
        assert!(restore_before_import(&dir).unwrap());
        let t: Transcript = pt_core::fsutil::read_json(&dir.join(files::TRANSCRIPT)).unwrap();
        assert_eq!(word(&t), "recognised");
        assert!(!dir.join(MANUAL).exists(), "there was no text of the researcher's own before");
        assert!(!dir.join(BEFORE_IMPORT).exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
