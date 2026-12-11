//! System information for support: when transcription fails or is slow on someone's computer,
//! they copy this text from Settings > About and send it along with their question. It
//! describes the computer and the app (versions, processor, memory, graphics chips and the
//! speed checks, models, FFmpeg, recent transcription figures) and never the research data:
//! interview names, file names and the user's folders are replaced before anything is shown.
//! Nothing is sent anywhere; the person decides what to do with the text.

use std::fmt::Write as _;
use std::path::Path;

use pt_core::project::Status;
use tauri::Manager;

use crate::commands::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub async fn system_info(app: tauri::AppHandle) -> CmdResult<String> {
    // Runs FFmpeg and probes hardware/GPU devices: keep off the UI thread.
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let mut out = String::new();
        let _ = write_report(&mut out, &app, &state);
        out
    })
    .await
    .map_err(|e| e.to_string())
}

fn write_report(out: &mut String, app: &tauri::AppHandle, state: &AppState) -> std::fmt::Result {
    let mut sys = sysinfo::System::new();
    sys.refresh_memory();
    sys.refresh_cpu_all();
    let gb = |b: u64| b as f64 / 1_073_741_824.0;

    match crate::build_label() {
        Some(b) => writeln!(out, "Polarity Transcribe {} ({b})", app.package_info().version)?,
        None => writeln!(out, "Polarity Transcribe {}", app.package_info().version)?,
    }
    writeln!(
        out,
        "Build: {} {}, graphics backend: {}",
        std::env::consts::OS,
        std::env::consts::ARCH,
        if cfg!(feature = "vulkan") {
            "Vulkan"
        } else if cfg!(feature = "metal") {
            "Metal"
        } else if cfg!(feature = "cuda") {
            "CUDA"
        } else {
            "none (processor only)"
        }
    )?;
    writeln!(out, "System: {}", sysinfo::System::long_os_version().unwrap_or_else(|| "unknown".into()))?;
    if let Some(k) = sysinfo::System::kernel_version() {
        writeln!(out, "Kernel: {k}")?;
    }
    writeln!(
        out,
        "Processor: {} ({} threads, {} cores), AVX2/FMA/F16C: {}",
        sys.cpus().first().map(|c| c.brand().trim().to_string()).unwrap_or_default(),
        std::thread::available_parallelism().map(|n| n.get()).unwrap_or(0),
        sysinfo::System::physical_core_count().unwrap_or(0),
        if crate::commands::cpu_supported() { "yes" } else { "NO (recognition not supported)" }
    )?;
    writeln!(out, "Memory: {:.1} GB, {:.1} GB available", gb(sys.total_memory()), gb(sys.available_memory()))?;

    // Graphics: every device, how its name is classified, the speed checks so far, the choice.
    writeln!(out)?;
    let (picked, _) = crate::commands::gpu_choice(&state.models_dir);
    let devices = pt_core::gpu::devices();
    if !crate::jobs::GPU_BUILD {
        writeln!(out, "Graphics: not used by this build")?;
    } else if devices.is_empty() {
        writeln!(out, "Graphics: no usable device found (no Vulkan driver, or none with enough memory)")?;
    } else {
        writeln!(out, "Graphics devices:")?;
        for d in &devices {
            writeln!(
                out,
                "  {}: {} ({}, {} MiB), name says: {:?}",
                d.index,
                d.name,
                if d.integrated { "integrated" } else { "graphics card" },
                d.memory_mib,
                pt_core::gpu::classify(d)
            )?;
        }
    }
    match std::fs::read_to_string(state.models_dir.join("gpu-check.json")) {
        Ok(checks) => writeln!(out, "Speed checks (gpu-check.json): {}", checks.split_whitespace().collect::<Vec<_>>().join(" "))?,
        Err(_) => writeln!(out, "Speed checks: none yet")?,
    }
    let settings = state.settings.lock().map(|s| s.clone()).ok();
    let use_gpu = settings.as_ref().map(|s| s.use_gpu).unwrap_or(true);
    writeln!(
        out,
        "Transcribes on: {}{}",
        picked.map(|d| d.name).unwrap_or_else(|| "the processor".into()),
        if use_gpu { "" } else { " (graphics switched off in Settings)" }
    )?;
    if let Ok(v) = std::env::var("PT_GPU_DEVICE") {
        writeln!(out, "PT_GPU_DEVICE={v}")?;
    }

    // Settings that change how transcription runs (no paths, no names).
    if let Some(s) = &settings {
        writeln!(
            out,
            "Settings: language {}, model {}, fast mode {}, threads {}, graphics {}",
            s.ui_language,
            s.model.as_deref().unwrap_or("default"),
            s.fast_mode,
            if s.threads == 0 { "automatic".to_string() } else { s.threads.to_string() },
            if s.use_gpu { "on" } else { "off" }
        )?;
    }

    // Models on disk.
    writeln!(out)?;
    writeln!(out, "Models:")?;
    let mut models: Vec<(String, u64)> = std::fs::read_dir(&state.models_dir)
        .map(|it| {
            it.flatten()
                .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
                .map(|e| (e.file_name().to_string_lossy().into_owned(), e.metadata().map(|m| m.len()).unwrap_or(0)))
                .filter(|(n, _)| n != "gpu-check.json")
                .collect()
        })
        .unwrap_or_default();
    models.sort();
    if models.is_empty() {
        writeln!(out, "  none")?;
    }
    for (name, size) in models {
        writeln!(out, "  {name} ({:.0} MB)", size as f64 / 1_048_576.0)?;
    }

    // FFmpeg: which one, and whether it starts.
    writeln!(out)?;
    let ffmpeg = pt_core::ffmpeg::ffmpeg_path();
    let which = if std::env::var_os("PT_FFMPEG").is_some() {
        "PT_FFMPEG"
    } else if ffmpeg.is_absolute() {
        "bundled with the app"
    } else {
        "from PATH"
    };
    let mut cmd = std::process::Command::new(&ffmpeg);
    cmd.arg("-version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let version = cmd
        .output()
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8_lossy(&o.stdout).lines().next().map(str::to_string))
        .unwrap_or_else(|| "does not start".into());
    writeln!(out, "FFmpeg ({which}): {version}")?;

    // The most recent interviews: how transcription went, and any error.
    writeln!(out)?;
    let secrets = collect_secrets(state);
    let mut projects = state.store.list();
    projects.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    writeln!(out, "Interviews: {} in total; the most recent:", projects.len())?;
    for (n, p) in projects.iter().take(5).enumerate() {
        let sources = p.sources.iter().flatten().count();
        let length: f64 = p.sources.iter().flatten().map(|s| s.duration).fold(0.0, f64::max);
        write!(out, "  {}. {:?}, {} recording(s), {:.0} min", n + 1, p.status, sources, length / 60.0)?;
        let report = state
            .store
            .dir(&p.id)
            .ok()
            .and_then(|dir| read_report(&dir.join(pt_core::pipeline::REPORT_FILE)));
        if let Some(r) = report {
            write!(
                out,
                "; {} words, recognition {:.1}x real time on {}, speakers told apart by {:?}, model {}",
                r.words,
                r.audio_seconds / r.asr_seconds.max(1e-9),
                r.device.as_deref().unwrap_or("the processor"),
                r.method,
                r.model
            )?;
            if !r.sparse.is_empty() {
                write!(out, ", {} passage(s) with few words", r.sparse.len())?;
            }
        }
        writeln!(out)?;
        if p.status == Status::Failed || p.error.is_some() {
            let msg = p
                .error
                .as_deref()
                .map(|m| scrub_with(m, &secrets))
                .unwrap_or_else(|| "(no message)".into());
            writeln!(out, "     error: {msg}")?;
        }
    }
    Ok(())
}

fn read_report(path: &Path) -> Option<pt_core::pipeline::JobReport> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

fn push_path_secret(secrets: &mut Vec<(String, &'static str)>, raw: &str, with: &'static str) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return;
    }
    secrets.push((trimmed.to_string(), with));
    // FFmpeg and Rust on Windows can print either separator for the same path.
    if trimmed.contains('\\') {
        secrets.push((trimmed.replace('\\', "/"), with));
    }
    if trimmed.contains('/') {
        secrets.push((trimmed.replace('/', "\\"), with));
    }
}

/// Collect everything that could identify the research or the person: interview names, study
/// names, the names and folders of imported recordings, watched folder, app data and home folder.
fn collect_secrets(state: &AppState) -> Vec<(String, &'static str)> {
    let mut secrets: Vec<(String, &'static str)> = Vec::new();
    for p in state.store.list() {
        secrets.push((p.name.clone(), "<interview>"));
        for s in p.sources.iter().flatten() {
            let path = Path::new(&s.original_path);
            if let Some(parent) = path.parent() {
                push_path_secret(&mut secrets, &parent.to_string_lossy(), "<folder>");
            }
            push_path_secret(&mut secrets, &s.original_path, "<recording>");
            secrets.push((s.file_name.clone(), "<recording>"));
            if let Some(stem) = path.file_stem() {
                secrets.push((stem.to_string_lossy().into_owned(), "<recording>"));
            }
        }
    }
    for study in state.studies.list() {
        secrets.push((study.name, "<study>"));
        if !study.interviewer.trim().is_empty() {
            secrets.push((study.interviewer, "<interviewer>"));
        }
    }
    if let Ok(settings) = state.settings.lock() {
        if !settings.watch_folder.trim().is_empty() {
            push_path_secret(&mut secrets, &settings.watch_folder, "<folder>");
        }
        if !settings.coder_name.trim().is_empty() {
            secrets.push((settings.coder_name.clone(), "<user>"));
        }
    }
    push_path_secret(&mut secrets, &state.data_dir.to_string_lossy(), "<app data>");
    if let Some(home) = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }) {
        push_path_secret(&mut secrets, &home.to_string_lossy(), "~");
    }
    if let Ok(user) = std::env::var(if cfg!(windows) { "USERNAME" } else { "USER" }) {
        secrets.push((user, "<user>"));
    }
    // Longest first, so a full path is replaced before the folder or name inside it.
    secrets.retain(|(s, _)| s.trim().chars().count() >= 3);
    secrets.sort_by(|a, b| b.0.len().cmp(&a.0.len()));
    secrets.dedup_by(|a, b| a.0.eq_ignore_ascii_case(&b.0));
    secrets
}

fn scrub_with(text: &str, secrets: &[(String, &'static str)]) -> String {
    let mut out = text.to_string();
    for (secret, with) in secrets {
        out = replace_ignoring_case(&out, secret, with);
    }
    redact_user_home_prefixes(&out)
}

/// Redact any remaining `/Users/<name>`, `/home/<name>`, or `<drive>:\Users\<name>` prefix that
/// might appear in an error from a file no longer in the store.
fn redact_user_home_prefixes(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let rest = &text[i..];
        let lower = rest.to_ascii_lowercase();
        let prefix_len = if lower.starts_with("/users/") {
            Some("/users/".len())
        } else if lower.starts_with("/home/") {
            Some("/home/".len())
        } else if bytes.len() - i >= 9
            && bytes[i].is_ascii_alphabetic()
            && bytes[i + 1] == b':'
            && (lower[2..].starts_with("\\users\\") || lower[2..].starts_with("/users/"))
        {
            Some(9)
        } else {
            None
        };
        if let Some(plen) = prefix_len {
            let after = &rest[plen..];
            let user_len = after
                .find(|c: char| matches!(c, '/' | '\\' | ':' | '"' | '\'' | ' ' | '\t' | '\n' | '\r' | ',' | ';'))
                .unwrap_or(after.len());
            if user_len > 0 {
                out.push('~');
                i += plen + user_len;
                continue;
            }
        }
        let ch = rest.chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

/// `text` with every occurrence of `find` replaced, ignoring ASCII case (Windows paths).
fn replace_ignoring_case(text: &str, find: &str, with: &str) -> String {
    let lower = text.to_ascii_lowercase();
    let needle = find.to_ascii_lowercase();
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    for (i, _) in lower.match_indices(&needle) {
        if i < last {
            continue;
        }
        out.push_str(&text[last..i]);
        out.push_str(with);
        last = i + needle.len();
    }
    out.push_str(&text[last..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use pt_core::asr::Language;

    #[test]
    fn replaces_paths_whatever_their_case() {
        assert_eq!(
            replace_ignoring_case(r"could not read C:\Users\Jan\Interview Piet.mp3: denied", r"c:\users\jan\interview piet.mp3", "<recording>"),
            "could not read <recording>: denied"
        );
        assert_eq!(replace_ignoring_case("Piet en piet", "piet", "<x>"), "<x> en <x>");
    }

    #[test]
    fn scrubs_error_variants_without_touching_hardware_lines() {
        let root = std::env::temp_dir().join(format!("pt-diag-test-{}", pt_core::fsutil::now_ms()));
        let state = AppState::new(root.clone()).unwrap();
        let mut study = state.studies.create("Kliniek Zuid", Language::Nl).unwrap();
        study.interviewer = "Dr. Bakker".into();
        state.studies.save(&mut study).unwrap();
        {
            let mut s = state.settings.lock().unwrap();
            s.watch_folder = r"D:\Opnames\Veldwerk".into();
        }
        let mut p = state.store.create("Mac", Language::Nl).unwrap();
        p.sources[0] = Some(pt_core::project::Source {
            file_name: "gesprek_jan.wav".into(),
            original_path: r"C:\Users\Sanne\Interviews\gesprek_jan.wav".into(),
            duration: 10.0,
            channels: 1,
            gain: 1.0,
            preview_gain: 1.0,
            stereo: pt_core::stereo::StereoVerdict {
                kind: pt_core::stereo::StereoKind::Mono,
                confidence: 1.0,
                correlation: 1.0,
                level_diff_db: 0.0,
                left_dominant: 0.0,
                right_dominant: 0.0,
                clipped_left: 0.0,
                clipped_right: 0.0,
                mono_channel: pt_core::ffmpeg::Channel::Mix,
            },
            trim_start: 0.0,
            trim_end: 0.0,
            modified_ms: None,
        });
        state.store.save(&mut p).unwrap();

        let secrets = collect_secrets(&state);
        // Mixed-slash path, study name, watch folder, and unknown user home path are scrubbed.
        let err = r"FFmpeg failed on C:/Users/Sanne/Interviews/gesprek_jan.wav in D:/Opnames/Veldwerk for Kliniek Zuid (tmp /Users/unknown/file.wav)";
        let scrubbed = scrub_with(err, &secrets);
        assert!(!scrubbed.contains("Sanne"), "scrubbed: {scrubbed}");
        assert!(!scrubbed.contains("gesprek_jan"), "scrubbed: {scrubbed}");
        assert!(!scrubbed.contains("Veldwerk"), "scrubbed: {scrubbed}");
        assert!(!scrubbed.contains("Kliniek Zuid"), "scrubbed: {scrubbed}");
        assert!(!scrubbed.contains("unknown"), "scrubbed: {scrubbed}");
        assert!(scrubbed.contains("~/file.wav"), "scrubbed: {scrubbed}");

        let _ = std::fs::remove_dir_all(&root);
    }
}
