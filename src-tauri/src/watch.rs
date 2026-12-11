//! The watched folder (src/lib/watch.ts): what the app remembers of it, kept in `watch.json`
//! beside settings.json for one folder at a time, and whether a new recording in it is complete.

use crate::commands::{err, CmdResult};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::UNIX_EPOCH;
use tauri::State;

const FILE: &str = "watch.json";

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct WatchMemory {
    pub folder: String,
    /// Recordings never to be taken (again): there when the folder was chosen, read in, or given up on.
    pub seen: Vec<String>,
    /// Recordings being read in, or whose reading failed: the interview made for each, and the tries.
    pub waiting: Vec<Waiting>,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Waiting {
    pub path: String,
    pub project_id: Option<String>,
    pub tries: u32,
}

fn load(dir: &Path, folder: &str) -> Option<WatchMemory> {
    pt_core::fsutil::read_json::<WatchMemory>(&dir.join(FILE)).ok().filter(|m| m.folder == folder)
}

/// Forget the memory of `folder` (of any folder when `None`).
fn forget(dir: &Path, folder: Option<&str>) {
    let path = dir.join(FILE);
    let stored = pt_core::fsutil::read_json::<WatchMemory>(&path).ok();
    if folder.is_none() || stored.is_none_or(|m| Some(m.folder.as_str()) == folder) {
        let _ = std::fs::remove_file(path);
    }
}

/// What the app remembers of `folder`; `None` when it remembers nothing of it.
#[tauri::command]
pub fn load_watch_memory(state: State<'_, AppState>, folder: String) -> Option<WatchMemory> {
    load(&state.data_dir, &folder)
}

#[tauri::command]
pub fn save_watch_memory(state: State<'_, AppState>, memory: WatchMemory) -> CmdResult<()> {
    pt_core::fsutil::write_json(&state.data_dir.join(FILE), &memory).map_err(err)
}

#[tauri::command]
pub fn forget_watch_memory(state: State<'_, AppState>, folder: Option<String>) {
    forget(&state.data_dir, folder.as_deref());
}

/// Size, modification time (ms) and whether another program still has the file open for writing.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStamp {
    size: u64,
    modified: u64,
    writing: bool,
}

/// On Windows a file being copied (Explorer, robocopy) has its final size from the start, and
/// its time may only change at the end; the writer holds it open, so opening it without letting
/// others write fails while the copy runs.
#[cfg(windows)]
fn being_written(path: &Path) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    const FILE_SHARE_READ: u32 = 0x1;
    const FILE_SHARE_DELETE: u32 = 0x4;
    const ERROR_SHARING_VIOLATION: i32 = 32;
    match std::fs::OpenOptions::new().read(true).share_mode(FILE_SHARE_READ | FILE_SHARE_DELETE).open(path) {
        Ok(_) => false,
        Err(e) => e.raw_os_error() == Some(ERROR_SHARING_VIOLATION),
    }
}

#[cfg(not(windows))]
fn being_written(_: &Path) -> bool {
    false
}

fn stamp(path: &Path) -> Option<FileStamp> {
    let meta = std::fs::metadata(path).ok().filter(|m| m.is_file())?;
    let modified = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
    Some(FileStamp { size: meta.len(), modified, writing: being_written(path) })
}

/// A stamp per path (`None` for one that is not a file), to tell when a new recording is complete.
#[tauri::command]
pub fn file_stamps(paths: Vec<String>) -> Vec<Option<FileStamp>> {
    paths.iter().map(|p| stamp(Path::new(p))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_is_per_folder_and_a_file_being_written_shows() {
        let dir = std::env::temp_dir().join(format!("pt-watch-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let memory = WatchMemory { folder: "D:/in".into(), seen: vec!["D:/in/a.m4a".into()], waiting: vec![] };
        pt_core::fsutil::write_json(&dir.join(FILE), &memory).unwrap();
        assert_eq!(load(&dir, "D:/in").unwrap().seen, ["D:/in/a.m4a"]);
        assert!(load(&dir, "D:/other").is_none());
        // Stopping an earlier folder does not forget the one watched now.
        forget(&dir, Some("D:/other"));
        assert!(load(&dir, "D:/in").is_some());
        forget(&dir, None);
        assert!(!dir.join(FILE).exists());

        let rec = dir.join("rec.m4a");
        let mut f = std::fs::File::create(&rec).unwrap();
        std::io::Write::write_all(&mut f, b"abc").unwrap();
        let s = stamp(&rec).unwrap();
        assert_eq!(s.size, 3);
        assert!(s.modified > 0);
        assert_eq!(s.writing, cfg!(windows), "still open for writing");
        drop(f);
        assert!(!stamp(&rec).unwrap().writing);
        assert!(stamp(&dir).is_none(), "a folder is no recording");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
