//! A copy of a video with subtitles in it: a track the player can switch on and off. Picture and
//! sound are copied as they are, so it is quick and nothing is lost; the original stays untouched.

use crate::ffmpeg;
use anyhow::{bail, Context, Result};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::Duration;

/// Written into every copy, to know it again: only such a file is ever replaced.
const MARK: &str = "Subtitles added by Polarity Transcribe";

/// The app is closing: copies being made are given up.
static CLOSING: AtomicBool = AtomicBool::new(false);
static RUNNING: AtomicUsize = AtomicUsize::new(0);

/// Stop the copies being made and take the unfinished files away, when the app closes. FFmpeg is a
/// program of its own: it would carry on, and leave a whole video under a name nobody knows.
pub fn close() {
    CLOSING.store(true, Ordering::SeqCst);
    for _ in 0..40 {
        if RUNNING.load(Ordering::SeqCst) == 0 {
            return;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

/// The container for the copy, by the video's own: MP4 and MOV keep theirs, and everything else
/// goes into an MKV, which holds any kind of picture and sound (also the AMR sound of old phones,
/// which an MP4 cannot). (`src/lib/batchPaths.ts` plans the
/// file names with the same rule.)
pub fn container(video: &Path) -> &'static str {
    match extension(video).as_str() {
        "mp4" | "m4v" => "mp4",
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
/// video) to `to`, whose extension is that of [`container`]. The file appears when it is whole. A
/// video that is there already and was not made here is left alone: the copy gets a number then.
/// Returns where it went.
pub fn embed(video: &Path, srt: &str, language: &str, to: &Path) -> Result<PathBuf> {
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
    let to = &free_name(video, to)?;
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent).with_context(|| format!("could not create {}", parent.display()))?;
    }
    let part = PathBuf::from(format!("{}.part", to.display()));
    let mut cmd = ffmpeg::ffmpeg_command();
    // genpts: old MPEG files leave out times that an MKV needs.
    cmd.args(["-y", "-fflags", "+genpts", "-i"]).arg(video);
    cmd.args(["-f", "srt", "-i", "pipe:0"]);
    // V: the picture, not a cover image. Tracks an MP4 cannot hold (a phone's sensor data) stay out.
    // Nothing of what else the file says about itself (a title, the maker, the place) goes along: it
    // can name the person whose name was just taken out of the subtitles.
    cmd.args(["-map", "0:V", "-map", "0:a", "-map", "1:0", "-map_metadata", "-1", "-map_chapters", "-1"]);
    cmd.args(["-metadata", &format!("comment={MARK}"), "-c", "copy", "-c:s", codec]);
    cmd.args(["-metadata:s:s:0", &format!("language={}", language_code(language)), "-disposition:s:0", "default"]);
    cmd.args(["-f", format]).arg(&part);
    RUNNING.fetch_add(1, Ordering::SeqCst);
    let made = run(cmd, srt.as_bytes().to_vec())
        .and_then(|()| std::fs::rename(&part, to).with_context(|| format!("could not write {}", to.display())));
    if made.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    RUNNING.fetch_sub(1, Ordering::SeqCst);
    made.map(|()| to.clone())
}

/// `to`, or the first numbered name after it that is free or holds an earlier copy made here.
fn free_name(video: &Path, to: &Path) -> Result<PathBuf> {
    let itself = video.canonicalize().ok();
    let stem = to.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let ext = extension(to);
    for n in 1..100 {
        let name = if n == 1 { to.to_path_buf() } else { to.with_file_name(format!("{stem} ({n}).{ext}")) };
        if !name.exists() || (name.canonicalize().ok() != itself && made_here(&name)) {
            return Ok(name);
        }
    }
    bail!("no free name for {}", to.display())
}

fn made_here(file: &Path) -> bool {
    ffmpeg::banner(file).is_ok_and(|text| text.contains(MARK))
}

/// Run FFmpeg with `input`, until it is done or the app closes.
fn run(mut cmd: std::process::Command, input: Vec<u8>) -> Result<()> {
    let mut child = cmd.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().context("could not start FFmpeg")?;
    let mut stdin = child.stdin.take().context("FFmpeg has no input")?;
    let mut stderr = child.stderr.take().context("FFmpeg has no messages")?;
    // Each on its own thread: FFmpeg can stop reading, or have more to say than a pipe holds.
    let feed = std::thread::spawn(move || stdin.write_all(&input));
    let said = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = stderr.read_to_string(&mut text);
        text
    });
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if CLOSING.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            bail!("the app is closing");
        }
        std::thread::sleep(Duration::from_millis(30));
    };
    let _ = feed.join();
    let said = said.join().unwrap_or_default();
    if !status.success() {
        bail!("{}", said.trim());
    }
    Ok(())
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
            assert!(!dir.join("nieuwe map").join(format!("les (ondertiteld).{ext}.part")).exists());
            // Again over itself: replaced, and no half file is left.
            embed(&video, srt, "nl", &to).unwrap();
        }
        assert_eq!(std::fs::read_dir(dir.join("nieuwe map")).unwrap().count(), 3);

        // What the video says about itself stays behind: a title can name the person.
        let named = dir.join("met titel.mov");
        let mut cmd = ffmpeg::ffmpeg_command();
        cmd.arg("-i").arg(&video).args(["-c", "copy", "-metadata", "title=Interview Jan de Vries", "-metadata", "location=+51.2+004.4/", "-f", "mov"]).arg(&named);
        assert!(cmd.output().unwrap().status.success());
        assert!(ffmpeg::banner(&named).unwrap().contains("Jan de Vries"));
        for ext in ["mp4", "mov", "mkv"] {
            let to = embed(&named, srt, "nl", &dir.join(format!("p01.{ext}"))).unwrap();
            let bytes = std::fs::read(&to).unwrap();
            for secret in ["Jan de Vries", "+51.2"] {
                assert!(!bytes.windows(secret.len()).any(|w| w == secret.as_bytes()), "{secret} in {ext}");
            }
        }
        // Someone's own video with that name is not replaced; a copy made here is.
        let own = dir.join("les (ondertiteld).mp4");
        std::fs::write(&own, &before).unwrap();
        assert_eq!(embed(&video, srt, "nl", &own).unwrap(), dir.join("les (ondertiteld) (2).mp4"));
        assert_eq!(embed(&video, srt, "nl", &own).unwrap(), dir.join("les (ondertiteld) (2).mp4"));
        assert_eq!(std::fs::read(&own).unwrap(), before);
        assert_eq!(std::fs::read(&video).unwrap(), before);
        // Beside the video itself, never over it; and not without subtitles.
        assert_eq!(embed(&video, srt, "nl", &video).unwrap(), dir.join("les 'één' (2).mp4"));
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
        assert_eq!((of("a/les.MP4"), of("les.mov"), of("les.webm"), of("tel.3gp"), of("les")), ("mp4", "mov", "mkv", "mkv", "mkv"));
    }
}
