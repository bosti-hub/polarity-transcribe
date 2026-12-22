//! A copy of a video with subtitles in it: a track the player can switch on and off. Picture and
//! sound are copied as they are, so it is quick and nothing is lost; the original stays untouched.

use crate::ffmpeg;
use anyhow::{bail, Context, Result};
use std::path::{Path, PathBuf};

/// The container for the copy, by the video's own: MP4 and MOV keep theirs, and everything else
/// goes into an MKV, which holds any kind of picture and sound. (`src/lib/batchPaths.ts` plans the
/// file names with the same rule.)
pub fn container(video: &Path) -> &'static str {
    match extension(video).as_str() {
        "mp4" | "m4v" | "3gp" | "3g2" => "mp4",
        "mov" => "mov",
        _ => "mkv",
    }
}

fn extension(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase()
}

/// Three-letter code (ISO 639-2) for the language of the track; players show it in their menu.
fn language_code(two: &str) -> &'static str {
    const CODES: &[(&str, &str)] = &[
        ("nl", "nld"), ("en", "eng"), ("de", "deu"), ("fr", "fra"), ("es", "spa"), ("it", "ita"), ("pt", "por"), ("pl", "pol"),
        ("tr", "tur"), ("ro", "ron"), ("uk", "ukr"), ("ru", "rus"), ("cs", "ces"), ("sv", "swe"), ("da", "dan"), ("no", "nor"),
        ("fi", "fin"), ("ca", "cat"), ("id", "ind"), ("bg", "bul"), ("el", "ell"), ("hu", "hun"), ("sk", "slk"), ("hr", "hrv"),
        ("sl", "slv"), ("lt", "lit"), ("lv", "lav"), ("et", "est"), ("vi", "vie"), ("hi", "hin"),
    ];
    CODES.iter().find(|(c, _)| *c == two).map_or("und", |(_, three)| three)
}

/// Seconds after the start of the file at which its sound starts. The transcript counts from the
/// first sound, a player from the start of the file; in most videos those are the same.
pub fn start_of_sound(video: &Path) -> f64 {
    let mut cmd = ffmpeg::ffmpeg_command();
    cmd.arg("-i").arg(video).args(["-map", "0:a:0", "-c", "copy", "-frames:a", "1", "-f", "framecrc", "-"]);
    let Ok(out) = cmd.stdin(std::process::Stdio::null()).output() else { return 0.0 };
    first_time(&String::from_utf8_lossy(&out.stdout)).filter(|s| (0.04..600.0).contains(s)).unwrap_or(0.0)
}

/// The time of the first packet in FFmpeg's `framecrc` listing: "#tb 0: 1/16000" gives the unit,
/// and a line is "stream, decode time, show time, …".
fn first_time(listing: &str) -> Option<f64> {
    let (num, den) = listing.lines().find_map(|l| l.strip_prefix("#tb 0:"))?.trim().split_once('/')?;
    let unit = num.parse::<f64>().ok()? / den.parse::<f64>().ok()?;
    let time = listing.lines().find(|l| !l.starts_with('#'))?.split(',').nth(2)?.trim().parse::<f64>().ok()?;
    Some(time * unit).filter(|t| t.is_finite())
}

/// Write `video` with the subtitles `srt` (text of an .srt file, times from the start of the
/// video) to `to`, whose extension is that of [`container`]. The file appears when it is whole.
pub fn embed(video: &Path, srt: &str, language: &str, to: &Path) -> Result<()> {
    let kind = extension(to);
    let (format, codec) = match kind.as_str() {
        "mp4" => ("mp4", "mov_text"),
        "mov" => ("mov", "mov_text"),
        "mkv" => ("matroska", "subrip"),
        _ => bail!("no subtitles in a .{kind} file"),
    };
    if !ffmpeg::probe(video)?.has_video {
        bail!("there is no picture in {}", video.display());
    }
    if srt.trim().is_empty() {
        bail!("there are no subtitles to add");
    }
    if let (Ok(a), Ok(b)) = (video.canonicalize(), to.canonicalize()) {
        if a == b {
            bail!("the copy cannot replace the video itself");
        }
    }
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent).with_context(|| format!("could not create {}", parent.display()))?;
    }
    let part = PathBuf::from(format!("{}.part", to.display()));
    let mut cmd = ffmpeg::ffmpeg_command();
    // genpts: old MPEG files leave out times that an MKV needs.
    cmd.args(["-y", "-fflags", "+genpts", "-i"]).arg(video);
    cmd.args(["-f", "srt", "-i", "pipe:0"]);
    // V: the picture, not a cover image. Tracks an MP4 cannot hold (a phone's sensor data) stay out.
    cmd.args(["-map", "0:V", "-map", "0:a", "-map", "1:0", "-map_metadata", "0", "-c", "copy", "-c:s", codec]);
    cmd.args(["-metadata:s:s:0", &format!("language={}", language_code(language)), "-disposition:s:0", "default"]);
    cmd.args(["-f", format]).arg(&part);
    let made = ffmpeg::feed(cmd, srt.as_bytes().to_vec())
        .and_then(|()| std::fs::rename(&part, to).with_context(|| format!("could not write {}", to.display())));
    if made.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    made
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_start_of_the_sound_is_read() {
        let late = "#software: Lavf61.7.100\n#tb 0: 1/16000\n#media_type 0: audio\n0,      30976,      30976,     1024,      537, 0x42691249\n";
        assert_eq!(first_time(late), Some(1.936));
        assert_eq!(first_time("#tb 0: 1/1000\n0, NOPTS, NOPTS, 64, 5, 0x1\n"), None);
        assert_eq!(first_time(""), None);
    }

    /// A two-second video through the real FFmpeg. Skipped where there is none (it is built for
    /// releases only).
    #[test]
    fn a_copy_gets_the_subtitles_and_keeps_the_rest() {
        if !ffmpeg::ffmpeg_command().arg("-version").output().is_ok_and(|o| o.status.success()) {
            eprintln!("no FFmpeg here: skipped");
            return;
        }
        let dir = std::env::temp_dir().join(format!("pt-subs-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let video = dir.join("les 'één'.mp4");
        std::fs::write(&video, include_bytes!("../assets/test/tiny.mp4")).unwrap();
        let before = std::fs::read(&video).unwrap();
        assert_eq!(start_of_sound(&video), 0.0);
        let srt = "1\n00:00:00,200 --> 00:00:01,500\nGoedemorgen, café\n\n";
        for ext in ["mp4", "mov", "mkv"] {
            let to = dir.join("nieuwe map").join(format!("les (ondertiteld).{ext}"));
            embed(&video, srt, "nl", &to).unwrap();
            let bytes = std::fs::read(&to).unwrap();
            let words = "Goedemorgen, café".as_bytes();
            assert!(bytes.windows(words.len()).any(|w| w == words), "{ext}");
            let p = ffmpeg::probe(&to).unwrap();
            assert!(p.has_video && p.has_audio, "{ext}");
            // Again over itself: replaced, and no half file is left.
            embed(&video, srt, "nl", &to).unwrap();
        }
        assert_eq!(std::fs::read_dir(dir.join("nieuwe map")).unwrap().count(), 3);
        assert_eq!(std::fs::read(&video).unwrap(), before);
        // Not over the video itself, not for a sound file, not without subtitles.
        assert!(embed(&video, srt, "nl", &video).is_err());
        assert!(embed(&video, "  ", "nl", &dir.join("a.mp4")).is_err());
        assert!(embed(&dir.join("gone.mp4"), srt, "nl", &dir.join("a.mp4")).is_err());
        assert!(!dir.join("a.mp4").exists() && !dir.join("a.mp4.part").exists());
        assert_eq!(std::fs::read(&video).unwrap(), before);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn every_interview_language_has_a_code() {
        for l in crate::language::LANGUAGES {
            assert_ne!(language_code(l.code), "und", "{}", l.code);
        }
        assert_eq!(language_code("xx"), "und");
    }

    #[test]
    fn the_copy_keeps_the_kind_of_file_where_it_can() {
        let of = |f: &str| container(Path::new(f));
        assert_eq!((of("a/les.MP4"), of("les.mov"), of("les.webm"), of("les.avi"), of("les")), ("mp4", "mov", "mkv", "mkv", "mkv"));
    }
}
