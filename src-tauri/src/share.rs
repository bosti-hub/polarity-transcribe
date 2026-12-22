//! Export and import of interviews and studies as one ZIP file, to pass work on to a colleague.
//! The archive itself is in `pt_core::share`.

use crate::state::AppState;
use pt_core::share::{self, Imported, Kind};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

/// Write a whole study (`study_id`) or the interviews `ids` to a ZIP file at `dest`. Returns how
/// many interviews went in; interviews that are not transcribed yet are left out.
#[tauri::command]
pub async fn export_archive(app: AppHandle, study_id: Option<String>, ids: Vec<String>, dest: String) -> CmdResult<usize> {
    tauri::async_runtime::spawn_blocking(move || -> CmdResult<usize> {
        let state = app.state::<AppState>();
        let all = state.store.list();
        let (kind, projects) = match &study_id {
            Some(sid) => (Kind::Study, all.into_iter().filter(|p| p.study_id.as_deref() == Some(sid.as_str())).collect::<Vec<_>>()),
            None => (Kind::Interviews, all.into_iter().filter(|p| ids.contains(&p.id)).collect()),
        };
        // A selection of interviews takes their study along when they share one.
        let sid = study_id.clone().or_else(|| {
            let first = projects.first()?.study_id.clone()?;
            projects.iter().all(|p| p.study_id.as_deref() == Some(first.as_str())).then_some(first)
        });
        let study = match sid {
            Some(id) => Some(state.studies.load(&id).map_err(err)?),
            None => None,
        };
        share::export(&state.store, kind, study.as_ref(), &projects, &PathBuf::from(dest)).map_err(err)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Import a ZIP file made by `export_archive`. `copy_suffix` is added to the name of a study or
/// interview that is already on this computer, so the two versions can be told apart.
#[tauri::command]
pub async fn import_archive(app: AppHandle, path: String, copy_suffix: String) -> CmdResult<Imported> {
    tauri::async_runtime::spawn_blocking(move || -> CmdResult<Imported> {
        let state = app.state::<AppState>();
        // The import takes the study lock only for the study itself, not while it unpacks.
        let got = share::import(&state.store, &state.studies, &PathBuf::from(path), &copy_suffix, &state.study_lock).map_err(err)?;
        // A study shared by an older version does not say whether it uses a language model.
        crate::studies::settle_model_use(&state);
        Ok(got)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The demo study's id, fixed when the archive is made (`demo/build_demo.py`).
pub const DEMO_STUDY: &str = "polarity-demo-study";
/// Where the demo archive is bundled, relative to the app's resources.
const DEMO_ARCHIVE: &str = "demo/polarity-demo.zip";

/// Add the example study that comes with the app: one coded interview with computer-generated
/// voices. When it is already here, nothing is imported again (an import of an existing study
/// would make a copy). Returns the study's id.
#[tauri::command]
pub async fn add_demo(app: AppHandle) -> CmdResult<String> {
    // One at a time, so a second call finds the study instead of importing a copy.
    static ADDING: std::sync::Mutex<()> = std::sync::Mutex::new(());
    tauri::async_runtime::spawn_blocking(move || -> CmdResult<String> {
        let state = app.state::<AppState>();
        let _guard = ADDING.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        if state.studies.load(DEMO_STUDY).is_ok() {
            return Ok(DEMO_STUDY.to_string());
        }
        let path = app
            .path()
            .resolve(DEMO_ARCHIVE, tauri::path::BaseDirectory::Resource)
            .map_err(|e| e.to_string())?;
        if !path.is_file() {
            return Err("the example project is not part of this installation".into());
        }
        let got = share::import(&state.store, &state.studies, &path, " (2)", &state.study_lock).map_err(err)?;
        Ok(got.study_id.unwrap_or_else(|| DEMO_STUDY.to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Whether the example study is on this computer (to offer adding it).
#[tauri::command]
pub fn has_demo(app: AppHandle) -> bool {
    app.state::<AppState>().studies.load(DEMO_STUDY).is_ok()
}
