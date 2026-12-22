//! Batch runs: finding the recordings in a folder and checking which outputs exist already.
//! The run itself (one hidden project per file, exported and deleted) is driven by the UI
//! through the ordinary project and job commands.

use pt_core::{ffmpeg, subtitles};
use serde::Serialize;
use std::path::{Path, PathBuf};

type CmdResult<T> = Result<T, String>;

/// More than this many files is almost certainly the wrong folder (a whole drive).
const MAX_FILES: usize = 5000;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaFile {
    path: String,
    /// The folder it was found in when a folder was chosen (for keeping subfolders in the
    /// output folder); `None` for a file chosen on its own.
    root: Option<String>,
}

fn has_extension(path: &Path, extensions: &[String]) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| extensions.iter().any(|x| x.eq_ignore_ascii_case(e)))
}

fn hidden(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with('.') || n.starts_with('$'))
}

fn walk(dir: &Path, recursive: bool, extensions: &[String], out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut entries: Vec<_> = entries.flatten().collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        if out.len() >= MAX_FILES {
            return;
        }
        let path = entry.path();
        if hidden(&path) {
            continue;
        }
        // The entry's own type: a link to a folder is not followed (no loops).
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            if recursive {
                walk(&path, true, extensions, out);
            }
        } else if kind.is_file() && has_extension(&path, extensions) {
            out.push(path);
        }
    }
}

/// The recordings among `paths`: files with one of `extensions`, and those inside folders
/// (and their subfolders when `recursive`). Each file once, in the order found.
#[tauri::command]
pub async fn list_media(paths: Vec<String>, recursive: bool, extensions: Vec<String>) -> CmdResult<Vec<MediaFile>> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out: Vec<MediaFile> = Vec::new();
        let mut seen = std::collections::HashSet::new();
        for p in paths {
            let path = PathBuf::from(&p);
            if path.is_dir() {
                let mut found = Vec::new();
                walk(&path, recursive, &extensions, &mut found);
                for f in found {
                    if seen.insert(f.clone()) {
                        out.push(MediaFile { path: f.to_string_lossy().into_owned(), root: Some(p.clone()) });
                    }
                }
            } else if path.is_file() && has_extension(&path, &extensions) && seen.insert(path.clone()) {
                out.push(MediaFile { path: p, root: None });
            }
            if out.len() >= MAX_FILES {
                break;
            }
        }
        out
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    /// Length of the sound in seconds.
    duration: f64,
    /// It has a moving picture, so subtitles can go into a copy of it.
    video: bool,
    /// For a video: how long after its start the sound starts (seconds; mostly 0). The
    /// transcript counts from the first sound, the player from the start.
    lead: f64,
}

/// What a recording is, if FFmpeg can tell (None for a file without sound).
#[tauri::command]
pub async fn media_info(path: String) -> Option<MediaInfo> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = Path::new(&path);
        let duration = ffmpeg::audio_duration(path)?;
        let video = ffmpeg::probe(path).is_ok_and(|p| p.has_video);
        Some(MediaInfo { duration, video, lead: if video { subtitles::start_of_sound(path) } else { 0.0 } })
    })
    .await
    .ok()
    .flatten()
}

/// Write a copy of the video at `path` to `dest` with the subtitles `srt` (the text of an .srt
/// file) as a track in it. Returns where it went: a number is added when someone's own video has
/// that name.
#[tauri::command]
pub async fn embed_subtitles(path: String, srt: String, language: String, dest: String) -> CmdResult<String> {
    tauri::async_runtime::spawn_blocking(move || subtitles::embed(Path::new(&path), &srt, &language, Path::new(&dest)))
        .await
        .map_err(|e| e.to_string())?
        .map(|to| to.to_string_lossy().into_owned())
        .map_err(|e| format!("the subtitles could not be put into the video: {e:#}"))
}

/// Whether each path exists, to find files a batch has written already.
#[tauri::command]
pub fn files_exist(paths: Vec<String>) -> Vec<bool> {
    paths.iter().map(|p| Path::new(p).is_file()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The names planned in the interface (src/lib/batchPaths.ts) and the container made here have
    /// to agree, or the copy is refused.
    #[test]
    fn the_interface_plans_the_same_containers() {
        let source = include_str!("../../src/lib/batchPaths.ts");
        for (ext, kind) in [("mp4", "mp4"), ("m4v", "mp4"), ("mov", "mov")] {
            assert_eq!(subtitles::container(Path::new(&format!("a.{ext}"))), kind);
            assert!(source.contains(&format!("[\"{ext}\", \"{kind}\"]")), "{ext}");
        }
    }

    #[test]
    fn walk_finds_media_in_subfolders_only_when_asked() {
        let root = std::env::temp_dir().join(format!("pt-batch-{}", std::process::id()));
        let sub = root.join("week 2");
        std::fs::create_dir_all(&sub).unwrap();
        std::fs::create_dir_all(root.join(".cache")).unwrap();
        for f in ["a.mp4", "notes.txt", "b.MKV"] {
            std::fs::write(root.join(f), b"x").unwrap();
        }
        std::fs::write(sub.join("c.m4a"), b"x").unwrap();
        std::fs::write(root.join(".cache").join("d.mp4"), b"x").unwrap();
        let ext: Vec<String> = ["mp4", "mkv", "m4a"].iter().map(|s| s.to_string()).collect();

        let names = |recursive| {
            let mut out = Vec::new();
            walk(&root, recursive, &ext, &mut out);
            out.iter().map(|p| p.file_name().unwrap().to_string_lossy().into_owned()).collect::<Vec<_>>()
        };
        assert_eq!(names(false), ["a.mp4", "b.MKV"]);
        assert_eq!(names(true), ["a.mp4", "b.MKV", "c.m4a"]);
        let _ = std::fs::remove_dir_all(&root);
    }
}

