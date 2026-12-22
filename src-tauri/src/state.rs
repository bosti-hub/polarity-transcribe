use anyhow::Result;
use pt_core::fsutil::{read_json, write_json};
use pt_core::project::Store;
use pt_core::study::StudyStore;
use pt_core::voices::VoiceStore;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

/// User preferences. Mirrors `Settings` in src/lib/types.ts.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub ui_language: String,
    pub theme: String,
    pub model: Option<String>,
    pub fast_mode: bool,
    /// 0 = automatic.
    pub threads: usize,
    pub use_gpu: bool,
    pub show_doubts: bool,
    pub doubt_threshold: f32,
    pub onboarded: bool,
    /// Look for a newer version on GitHub at startup.
    pub check_updates: bool,
    /// Seconds playback jumps back when resuming after a pause (0 = off).
    pub rewind_seconds: f64,
    /// Extra keys (for example a foot pedal) for play/pause, back and forward; "" = none.
    pub key_play_pause: String,
    pub key_back: String,
    pub key_forward: String,
    /// Underline spelling mistakes in the editor.
    pub spellcheck: bool,
    /// Legacy opt-out, only consulted when finishing onboarding.
    pub show_tutorial: bool,
    /// Names and terms for every transcription (the researcher's own word list), after those of
    /// the interview and its study.
    pub glossary: Vec<String>,
    /// A folder whose new recordings become interviews while the app runs; "" = none.
    pub watch_folder: String,
    /// The study those interviews go into; "" = the library.
    pub watch_study: String,
    /// Transcribe them straight away.
    pub watch_transcribe: bool,
    /// The researcher's name as a coder, stored with each coding (to compare and merge the work of
    /// two coders); "" = not given.
    pub coder_name: String,
    /// How much the manual explains: "beginner" or "expert".
    pub help_level: String,
}

impl Default for Settings {
    fn default() -> Self {
        // Follow the system language on first start: Dutch for Dutch systems, English otherwise.
        let dutch = std::env::var("LANG").map(|l| l.to_lowercase().starts_with("nl")).unwrap_or(false);
        Self {
            ui_language: if dutch { "nl" } else { "en" }.to_string(),
            theme: "system".into(),
            model: None,
            fast_mode: false,
            threads: 0,
            use_gpu: true,
            show_doubts: true,
            doubt_threshold: 0.5,
            onboarded: false,
            check_updates: true,
            rewind_seconds: 1.5,
            key_play_pause: String::new(),
            key_back: String::new(),
            key_forward: String::new(),
            spellcheck: false,
            show_tutorial: true,
            glossary: Vec::new(),
            watch_folder: String::new(),
            watch_study: String::new(),
            watch_transcribe: false,
            coder_name: String::new(),
            help_level: "beginner".into(),
        }
    }
}

/// The stored settings, or the defaults. A file that cannot be read is kept under another name: it
/// holds the researcher's word list and coder name, and the next change writes a new one.
fn read_settings(data_dir: &Path) -> Settings {
    let path = data_dir.join("settings.json");
    read_json(&path).unwrap_or_else(|_| {
        if path.exists() {
            let _ = std::fs::rename(&path, data_dir.join(format!("settings-not-read-{}.json", pt_core::fsutil::now_ms())));
        }
        Settings::default()
    })
}

/// Remove the temporary files of writes that were cut short (see `fsutil::write_atomic`); the
/// interviews' own folders are done by `Store::sweep`.
fn sweep_unfinished(dir: &Path) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let path = entry.path();
        if path.extension().is_some_and(|x| x == "tmp") && path.is_file() {
            let _ = std::fs::remove_file(path);
        }
    }
}

/// Latest progress of the running job, as sent to the UI.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobProgress {
    pub project_id: String,
    pub stage: pt_core::pipeline::Stage,
    pub stage_fraction: f32,
    pub fraction: f32,
    pub eta_seconds: Option<f64>,
    pub preview: Option<String>,
    /// "running" | "done" | "error" | "cancelled"
    pub state: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub struct JobHandle {
    pub project_id: String,
    pub cancel: Arc<AtomicBool>,
    pub last: Arc<Mutex<Option<JobProgress>>>,
}

/// Why a recording still opening devices (`RecorderSlot::Starting`) was cancelled.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StartAbort {
    Discard,
    Exit,
}

pub enum RecorderSlot {
    Idle,
    /// Opening audio devices / waiting for OS permission prompts into this folder.
    Starting { dir: PathBuf, abort: Option<StartAbort> },
    /// Running recorder alongside an OS sleep-prevention guard (released automatically on stop/drop).
    Running(pt_core::record::Recorder, Option<keepawake::KeepAwake>),
}

impl RecorderSlot {
    pub fn active_dir(&self) -> Option<&std::path::Path> {
        match self {
            RecorderSlot::Idle => None,
            RecorderSlot::Starting { dir, .. } => Some(dir.as_path()),
            RecorderSlot::Running(r, _) => Some(r.dir()),
        }
    }
}

/// Control flags for an in-flight model download.
#[derive(Clone)]
pub struct DownloadControl {
    pub cancel: Arc<AtomicBool>,
    /// Set by `delete_model` while a download is running so the download thread deletes `.part`
    /// once its file handle is closed (avoiding Windows sharing violations).
    pub delete_on_exit: Arc<AtomicBool>,
}

/// Per-(project, slot) lock table serialising audio imports and removals on the same slot.
type SlotLocks = HashMap<(String, usize), Arc<Mutex<()>>>;

pub struct AppState {
    pub data_dir: PathBuf,
    pub models_dir: PathBuf,
    pub store: Store,
    pub studies: StudyStore,
    /// Held while a study file is read, changed and written, so changes never overwrite each other.
    pub study_lock: Mutex<()>,
    /// Voice prints of studies with voice recognition switched on (proof of concept).
    pub voices: VoiceStore,
    /// Held while a study's voice prints are read, changed and written.
    pub voice_lock: Mutex<()>,
    pub settings: Mutex<Settings>,
    /// Cancel flags of running imports, keyed by (project id, slot).
    pub imports: Mutex<HashMap<(String, usize), Arc<AtomicBool>>>,
    /// Per-(project, slot) locks serialising audio import/removal so two imports never race on `.part` files.
    pub import_locks: Mutex<SlotLocks>,
    /// Control flags of running model downloads, keyed by model id.
    pub downloads: Mutex<HashMap<String, DownloadControl>>,
    /// Serialises downloading/verifying the shared speaker voice model across concurrent speech downloads.
    pub voice_download_lock: Arc<Mutex<()>>,
    /// The transcription job, if one is running. Only one runs at a time: it uses every core.
    pub job: Mutex<Option<JobHandle>>,
    /// Interviews waiting to be transcribed after the running one, in order.
    pub queue: Mutex<VecDeque<String>>,
    /// The online interview being recorded, if any.
    pub recorder: Mutex<RecorderSlot>,
}

impl AppState {
    pub fn new(data_dir: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&data_dir)?;
        let models_dir = data_dir.join("models");
        std::fs::create_dir_all(&models_dir)?;
        let store = Store::new(data_dir.join("projects"))?;
        let studies = StudyStore::new(data_dir.join("studies"))?;
        let voices = VoiceStore::new(data_dir.join("voices"));
        for dir in [&data_dir, &data_dir.join("studies"), &data_dir.join("voices")] {
            sweep_unfinished(dir);
        }
        let settings = read_settings(&data_dir);
        let state = Self {
            data_dir,
            models_dir,
            store,
            studies,
            study_lock: Mutex::new(()),
            voices,
            voice_lock: Mutex::new(()),
            settings: Mutex::new(settings),
            imports: Mutex::new(HashMap::new()),
            import_locks: Mutex::new(HashMap::new()),
            downloads: Mutex::new(HashMap::new()),
            voice_download_lock: Arc::new(Mutex::new(())),
            job: Mutex::new(None),
            queue: Mutex::new(VecDeque::new()),
            recorder: Mutex::new(RecorderSlot::Idle),
        };
        crate::coding_edit::recover(&state)?;
        crate::studies::settle_model_use(&state);
        Ok(state)
    }

    /// Per-(project, slot) mutex serialising audio imports and removals on the same slot.
    pub fn import_slot_lock(&self, id: &str, slot: usize) -> Arc<Mutex<()>> {
        self.import_locks
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .entry((id.to_string(), slot))
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    }

    /// Where recordings wait until they are an interview.
    pub fn recordings_dir(&self) -> PathBuf {
        self.data_dir.join("recordings")
    }

    pub fn save_settings(&self, settings: &Settings) -> Result<()> {
        write_json(&self.data_dir.join("settings.json"), settings)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A settings.json that could not be read was replaced by the defaults at the next change of a
    /// setting: the researcher's word list, coder name and watched folder were gone for good.
    #[test]
    fn settings_that_cannot_be_read_are_kept_aside() {
        let root = std::env::temp_dir().join(format!("pt-settings-{}", pt_core::study::new_id()));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("settings.json"), r#"{"glossary":["Kwalitatief"],"threads":"#).unwrap();
        let state = AppState::new(root.clone()).unwrap();
        state.save_settings(&Settings::default()).unwrap();
        let kept: Vec<String> = std::fs::read_dir(&root)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().starts_with("settings-not-read-"))
            .map(|e| std::fs::read_to_string(e.path()).unwrap())
            .collect();
        assert_eq!(kept, [r#"{"glossary":["Kwalitatief"],"threads":"#]);
        let _ = std::fs::remove_dir_all(&root);
    }

    /// A write cut short (a power cut) leaves its temporary file: beside a study it holds the
    /// pseudonym key, in `voices` a voice print. Only the interviews' folders were cleaned up.
    #[test]
    fn unfinished_writes_are_removed_everywhere_at_the_start() {
        let root = std::env::temp_dir().join(format!("pt-unfinished-{}", pt_core::study::new_id()));
        AppState::new(root.clone()).unwrap();
        std::fs::create_dir_all(root.join("voices")).unwrap();
        let left = ["studies/a.json.12-3.tmp", "voices/a.json.12-3.tmp", "pending-coding-edit.json.12-3.tmp", "settings.json.12-3.tmp"];
        for name in left {
            std::fs::write(root.join(name), "{").unwrap();
        }
        AppState::new(root.clone()).unwrap();
        for name in left {
            assert!(!root.join(name).exists(), "{name}");
        }
        let _ = std::fs::remove_dir_all(&root);
    }
}
