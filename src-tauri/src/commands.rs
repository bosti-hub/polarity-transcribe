use crate::state::{AppState, Settings};
use pt_core::asr::Language;
use pt_core::import;
use pt_core::project::{files, Layout, Project, Review, Status};
use pt_core::transcript::Transcript;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};

pub(crate) type CmdResult<T> = Result<T, String>;

pub(crate) fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectView {
    #[serde(flatten)]
    project: Project,
    /// Absolute path of the project folder (for media URLs).
    dir: String,
    layout: Layout,
    /// The decoded recordings are here, so the interview can be transcribed again. False for an
    /// interview imported from a colleague's export, which holds only the playback audio.
    has_recordings: bool,
}

pub(crate) fn view(state: &AppState, project: Project) -> CmdResult<ProjectView> {
    let path = state.store.dir(&project.id).map_err(err)?;
    let has_recordings = project
        .sources
        .iter()
        .enumerate()
        .all(|(slot, s)| s.is_none() || path.join(files::pcm(slot, false)).is_file());
    let dir = path.to_string_lossy().into_owned();
    let layout = project.layout();
    Ok(ProjectView { project, dir, layout, has_recordings })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: String,
    data_dir: String,
    os: &'static str,
    cpu_threads: usize,
    cpu_name: String,
    ram_gb: f64,
    /// False on processors that lack the instructions the recogniser was built for.
    cpu_supported: bool,
    gpu_build: bool,
    /// The graphics device transcription would use, if the build supports one and one fits.
    gpu: Option<String>,
    /// Whether that device is built into the processor (slower than a graphics card).
    gpu_integrated: bool,
    /// Graphics built into the processor that turned out slower than the processor itself.
    gpu_slower: Option<String>,
    /// Installed from the Microsoft Store, which then provides the updates.
    store: bool,
}

/// The graphics device that would be used, and an integrated one that lost its speed race.
pub(crate) fn gpu_choice(models_dir: &std::path::Path) -> (Option<pt_core::gpu::GpuDevice>, Option<String>) {
    pt_core::gpu::set_check_file(models_dir.join("gpu-check.json"));
    let picked = pt_core::gpu::pick();
    let slower = if picked.is_none() {
        pt_core::gpu::devices().into_iter().find(|d| d.integrated).map(|d| d.name)
    } else {
        None
    };
    (picked, slower)
}

pub(crate) fn cpu_supported() -> bool {
    #[cfg(target_arch = "x86_64")]
    {
        std::is_x86_feature_detected!("avx2") && std::is_x86_feature_detected!("fma") && std::is_x86_feature_detected!("f16c")
    }
    #[cfg(not(target_arch = "x86_64"))]
    {
        true
    }
}

// Off the main thread: the first start after an update compiles the GPU's shaders, which took 15
// seconds on a busy Mac, with a window that did not respond.
#[tauri::command(async)]
pub fn app_info(app: tauri::AppHandle, state: State<'_, AppState>) -> AppInfo {
    let mut sys = sysinfo::System::new();
    sys.refresh_memory();
    sys.refresh_cpu_all();
    let (gpu, gpu_slower) = gpu_choice(&state.models_dir);
    AppInfo {
        // The version the updater compares against (from Cargo.toml).
        version: app.package_info().version.to_string(),
        // Where Explorer finds it: a Store install keeps it inside the package's folder.
        data_dir: state.data_dir.to_string_lossy().into_owned(),
        os: std::env::consts::OS,
        cpu_threads: std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4),
        cpu_name: sys.cpus().first().map(|c| c.brand().trim().to_string()).unwrap_or_default(),
        ram_gb: (sys.total_memory() as f64 / 1_073_741_824.0 * 10.0).round() / 10.0,
        cpu_supported: cpu_supported(),
        gpu_build: crate::jobs::GPU_BUILD,
        gpu_integrated: gpu.as_ref().is_some_and(|d| d.integrated),
        gpu: gpu.map(|d| d.name),
        gpu_slower,
        store: crate::package::from_store(),
    }
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_settings(app: tauri::AppHandle, state: State<'_, AppState>, mut settings: Settings) -> CmdResult<()> {
    settings.glossary = crate::studies::clean_list(settings.glossary, 200);
    settings.coder_name = settings.coder_name.trim().chars().take(60).collect();
    if settings.help_level != "expert" {
        settings.help_level = "beginner".into();
    }
    state.save_settings(&settings).map_err(err)?;
    let language_changed = state.settings.lock().unwrap().ui_language != settings.ui_language;
    #[cfg(target_os = "macos")]
    if language_changed {
        // The menu bar follows the app's language.
        if let Ok(menu) = crate::menu::build(&app, settings.ui_language == "nl") {
            let _ = app.set_menu(menu);
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, language_changed);
    *state.settings.lock().unwrap() = settings;
    Ok(())
}

#[tauri::command]
pub fn list_projects(state: State<'_, AppState>) -> CmdResult<Vec<ProjectView>> {
    // The files of a batch run are not interviews: they are gone again once exported.
    state.store.list().into_iter().filter(|p| !p.batch).map(|p| view(&state, p)).collect()
}

/// Create an interview. In a study it takes the study's defaults and gets a new participant code.
/// `batch`: a file of a batch run, hidden from the library and deleted after its export.
/// Off the main thread (`async`): it waits for the study lock.
#[tauri::command(async)]
pub fn create_project(
    state: State<'_, AppState>,
    name: String,
    language: Language,
    study_id: Option<String>,
    batch: Option<bool>,
) -> CmdResult<ProjectView> {
    let p = new_project(&state, &name, language, study_id.as_deref(), batch == Some(true))?;
    view(&state, p)
}

pub(crate) fn new_project(state: &AppState, name: &str, language: Language, study_id: Option<&str>, batch: bool) -> CmdResult<Project> {
    let study = match study_id.filter(|s| !s.is_empty()) {
        Some(id) => Some(state.studies.load(id).map_err(err)?),
        None => None,
    };
    let mut p = state.store.create(name, study.as_ref().map(|s| s.language).unwrap_or(language)).map_err(err)?;
    p.tag_language = match &study {
        Some(s) => s.tag_language,
        None => p.language.tags_for_interface(interface_tags(state)),
    };
    if p.tag_language.is_some() {
        state.store.save(&mut p).map_err(err)?;
    }
    if batch && study.is_none() {
        p.batch = true;
        state.store.save(&mut p).map_err(err)?;
    }
    if let Some(study) = study {
        join_study(state, &mut p, &study.id)?;
        p.pause_threshold = study.pause_threshold;
        p.interviewer = study.interviewer.clone();
        state.store.save(&mut p).map_err(err)?;
    }
    Ok(p)
}

/// Put an interview in a study with a new participant of its own.
fn join_study(state: &AppState, p: &mut Project, study_id: &str) -> CmdResult<()> {
    let (_, participant) = crate::studies::with_study(state, study_id, |s| s.add_participant())?;
    p.study_id = Some(study_id.to_string());
    p.participant_ids = vec![participant];
    Ok(())
}

#[tauri::command]
pub fn get_project(state: State<'_, AppState>, id: String) -> CmdResult<ProjectView> {
    let p = state.store.load(&id).map_err(err)?;
    view(&state, p)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrimPatch {
    slot: usize,
    start: f64,
    end: f64,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPatch {
    name: Option<String>,
    language: Option<Language>,
    /// "auto" | "split" | "mono"
    stereo_mode: Option<String>,
    speaker_count: Option<u8>,
    pause_threshold: Option<f64>,
    verbatim: Option<bool>,
    glossary: Option<Vec<String>>,
    model: Option<String>,
    trims: Option<Vec<TrimPatch>>,
    /// Move to another study; "" takes the interview out of its study.
    study_id: Option<String>,
    participant_ids: Option<Vec<String>>,
    /// "YYYY-MM-DD", or "" for the recording's file date.
    interview_date: Option<String>,
    interviewer: Option<String>,
    tags: Option<Vec<String>>,
    notes: Option<String>,
    review: Option<Review>,
    /// `false` makes a batch run's file an ordinary interview (kept when its export failed).
    batch: Option<bool>,
}

#[tauri::command]
pub fn update_project(app: AppHandle, state: State<'_, AppState>, id: String, patch: ProjectPatch) -> CmdResult<ProjectView> {
    let lock = state.store.lock(&id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let mut p = state.store.load(&id).map_err(err)?;
    crate::coding_edit::check_pending(&state)?;
    let was_unchecked = p.review == Review::Todo;
    if let Some(name) = patch.name {
        let name = name.trim();
        if !name.is_empty() {
            p.name = name.to_string();
        }
    }
    if let Some(l) = patch.language {
        if l != p.language {
            p.tag_language = l.tags_for_interface(interface_tags(&state));
        }
        p.language = l;
    }
    if let Some(mode) = patch.stereo_mode {
        p.split_stereo = match mode.as_str() {
            "split" => Some(true),
            "mono" => Some(false),
            _ => None,
        };
    }
    if let Some(n) = patch.speaker_count {
        p.speaker_count = n.min(pt_core::diarize::MAX_VOICES as u8);
    }
    if let Some(t) = patch.pause_threshold {
        p.pause_threshold = t.clamp(0.5, 60.0);
    }
    if let Some(v) = patch.verbatim {
        p.verbatim = v;
    }
    if let Some(g) = patch.glossary {
        p.glossary = g.into_iter().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).take(60).collect();
    }
    if let Some(m) = patch.model {
        p.model = if m.is_empty() { None } else { Some(m) };
    }
    set_trims(&mut p, patch.trims.unwrap_or_default());

    // ---- interview details
    if let Some(target) = patch.study_id {
        let target = Some(target).filter(|t| !t.is_empty());
        if target != p.study_id {
            // Validate the destination study before detaching from the old study.
            if let Some(new) = &target {
                state.studies.load(new).map_err(err)?;
            }
            if let Some(old) = p.study_id.take() {
                if let Ok(old_study) = state.studies.load(&old) {
                    crate::studies::preserve_from_study(&state, &old_study, &p.id)?;
                }
                let released = std::mem::take(&mut p.participant_ids);
                crate::studies::release_participants(&state, &old, &released, &p.id);
                crate::voices::forget_project(&state, &old, &p.id);
            }
            p.participant_ids.clear();
            if let Some(new) = target {
                join_study(&state, &mut p, &new)?;
            }
        }
    }
    if let Some(ids) = patch.participant_ids {
        if let Some(study) = p.study_id.clone() {
            let dropped: Vec<String> = p.participant_ids.iter().filter(|x| !ids.contains(x)).cloned().collect();
            p.participant_ids = ids;
            crate::studies::release_participants(&state, &study, &dropped, &p.id);
        }
    }
    if let Some(d) = patch.interview_date {
        let d = d.trim();
        let valid = d.len() == 10 && d.chars().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() });
        p.interview_date = valid.then(|| d.to_string());
    }
    if let Some(i) = patch.interviewer {
        p.interviewer = i.trim().to_string();
    }
    if let Some(tags) = patch.tags {
        let mut clean: Vec<String> = Vec::new();
        for t in tags {
            let t = t.trim().to_string();
            if !t.is_empty() && !clean.iter().any(|c| c.eq_ignore_ascii_case(&t)) {
                clean.push(t);
            }
        }
        if let Some(study) = p.study_id.clone() {
            let _ = crate::studies::with_study(&state, &study, |s| clean.iter().for_each(|t| s.learn_tag(t)));
        }
        p.tags = clean;
    }
    if let Some(n) = patch.notes {
        p.notes = n;
    }
    if let Some(r) = patch.review {
        p.review = r;
    }
    if patch.batch == Some(false) {
        p.batch = false;
    }
    state.store.save(&mut p).map_err(err)?;
    // Checked: the speakers' names are right now, so the interviewer's voice can be learned
    // (only in a study with voice recognition switched on).
    if was_unchecked && p.review != Review::Todo && p.study_id.is_some() {
        crate::voices::learn_later(&app, p.id.clone());
    }
    view(&state, p)
}

fn set_trims(p: &mut Project, trims: Vec<TrimPatch>) {
    // The transcript there is keeps its times, whatever is chosen for the next one.
    if p.status == Status::Ready && p.transcript_start.is_none() && !trims.is_empty() {
        p.transcript_start = p.sources.iter().flatten().next().map(|s| s.trim_start);
    }
    for t in trims {
        if let Some(Some(src)) = p.sources.get_mut(t.slot) {
            let start = t.start.clamp(0.0, src.duration);
            let end = t.end.clamp(start, src.duration);
            src.trim_start = start;
            src.trim_end = end;
        }
    }
}

/// Off the main thread (`async`): it can wait seconds for an import or transcription to stop.
#[tauri::command(async)]
pub fn delete_project(app: AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<()> {
    let project = state.store.load(&id).ok();
    delete_project_files(&state, &id)?;
    crate::jobs::emit_queue(&app, &state);
    match project {
        Some(p) => {
            if let Some(study) = p.study_id {
                crate::studies::release_participants(&state, &study, &p.participant_ids, &p.id);
                // Everything derived from the recording goes with it, the voice print too.
                crate::voices::forget_project(&state, &study, &p.id);
            }
        }
        None => {
            // Damaged project.json: still scrub any voice print referencing this interview id.
            crate::voices::forget_project_everywhere(&state, &id);
        }
    }
    Ok(())
}

/// Stop work on an interview and delete its folder.
pub fn delete_project_files(state: &AppState, id: &str) -> CmdResult<()> {
    let id = id.to_string();
    state.queue.lock().unwrap().retain(|q| q != &id);
    // Stop anything still writing into the folder first.
    let mut had_imports = false;
    for (key, flag) in state.imports.lock().unwrap().iter() {
        if key.0 == id {
            flag.store(true, Ordering::Relaxed);
            had_imports = true;
        }
    }
    if had_imports {
        for _ in 0..50 {
            if !state.imports.lock().unwrap().keys().any(|(pid, _)| pid == &id) {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
    }
    let running = state.job.lock().unwrap().as_ref().filter(|j| j.project_id == id).map(|j| j.cancel.clone());
    if let Some(cancel) = running {
        cancel.store(true, Ordering::Relaxed);
        // Wait only until THIS project's job finishes (another queued job may start right after).
        for _ in 0..100 {
            if state.job.lock().unwrap().as_ref().is_none_or(|j| j.project_id != id) {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
    }
    let lock = state.store.lock(&id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    crate::coding_edit::check_pending(state)?;
    crate::coding_edit::forget(&state.data_dir, &id).map_err(err)?;
    state.store.delete(&id).map_err(err)
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ImportProgress {
    project_id: String,
    slot: usize,
    fraction: f32,
}

/// Decode a recording into the project. Resolves when the import has finished.
#[tauri::command]
pub async fn import_audio(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    slot: usize,
    path: String,
) -> CmdResult<ProjectView> {
    if slot > 1 {
        return Err("invalid slot".into());
    }
    let dir = state.store.dir(&id).map_err(err)?;
    let cancel = Arc::new(AtomicBool::new(false));
    if let Some(old) = state.imports.lock().unwrap().insert((id.clone(), slot), cancel.clone()) {
        old.store(true, Ordering::Relaxed);
    }
    let slot_lock = state.import_slot_lock(&id, slot);

    let (pid, flag) = (id.clone(), cancel.clone());
    let result = tauri::async_runtime::spawn_blocking(move || {
        // Wait for any previous import on this slot to finish cancelling and close its `.part` handles.
        let _slot_guard = slot_lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        if flag.load(Ordering::Relaxed) {
            anyhow::bail!("import cancelled");
        }
        import::import_source(&dir, slot, &PathBuf::from(path), &flag, |fraction| {
            let _ = app.emit("import-progress", ImportProgress { project_id: pid.clone(), slot, fraction });
        })
    })
    .await
    .map_err(|e| e.to_string())?;

    {
        let mut imports = state.imports.lock().unwrap();
        if imports.get(&(id.clone(), slot)).is_some_and(|f| Arc::ptr_eq(f, &cancel)) {
            imports.remove(&(id.clone(), slot));
        }
    }
    let source = result.map_err(err)?;

    // Under the project's lock: two imports finishing together each keep their own slot.
    let (p, ()) = state
        .store
        .update(&id, |p| {
            if p.sources.len() < 2 {
                p.sources.resize(2, None);
            }
            p.sources[slot] = Some(source);
            p.split_stereo = None;
            p.status = Status::Setup;
        })
        .map_err(err)?;
    if let Some(study) = &p.study_id {
        crate::voices::forget_project(&state, study, &p.id);
    }
    view(&state, p)
}

#[tauri::command]
pub fn cancel_import(state: State<'_, AppState>, id: String, slot: usize) {
    if let Some(flag) = state.imports.lock().unwrap().get(&(id, slot)) {
        flag.store(true, Ordering::Relaxed);
    }
}

#[tauri::command]
pub async fn remove_audio(app: AppHandle, id: String, slot: usize) -> CmdResult<ProjectView> {
    if slot > 1 {
        return Err("invalid slot".into());
    }
    let app_for_task = app.clone();
    let (p, queue_changed) = tauri::async_runtime::spawn_blocking(move || {
        let state = app_for_task.state::<AppState>();
        remove_audio_inner(&state, &id, slot)
    })
    .await
    .map_err(|e| e.to_string())??;
    let state = app.state::<AppState>();
    if queue_changed {
        crate::jobs::emit_queue(&app, &state);
    }
    view(&state, p)
}

fn remove_audio_inner(state: &AppState, id: &str, slot: usize) -> CmdResult<(Project, bool)> {
    if state.job.lock().unwrap_or_else(std::sync::PoisonError::into_inner).as_ref().is_some_and(|j| j.project_id == id) {
        return Err("cannot remove a recording while it is being transcribed".into());
    }
    let queue_changed = {
        let mut queue = state.queue.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let before = queue.len();
        queue.retain(|q| q != id);
        queue.len() != before
    };
    if let Some(flag) = state.imports.lock().unwrap_or_else(std::sync::PoisonError::into_inner).get(&(id.to_string(), slot)) {
        flag.store(true, Ordering::Relaxed);
    }
    let slot_lock = state.import_slot_lock(id, slot);
    let _slot_guard = slot_lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let lock = state.store.lock(id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let mut p = state.store.load(id).map_err(err)?;
    let dir = state.store.dir(id).map_err(err)?;
    if let Some(s) = p.sources.get_mut(slot) {
        *s = None;
    }
    import::remove_source(&dir, slot);
    p.split_stereo = None;
    // If the user linked a recording to a text-only transcript and then removed the recording,
    // restore Ready so they are not locked out of their existing transcript.
    if p.sources.iter().all(Option::is_none) && dir.join(files::TRANSCRIPT).is_file() {
        p.status = Status::Ready;
        // The transcript is the researcher's text again: what manual.json kept becomes the marker.
        if let Ok(Some(manual)) = crate::manual::read_manual(&dir) {
            if manual.pending {
                let _ = crate::manual::write_manual(&dir, crate::manual::Manual::linked());
            }
        }
    }
    state.store.save(&mut p).map_err(err)?;
    if let Some(study) = &p.study_id {
        crate::voices::forget_project(state, study, &p.id);
    }
    Ok((p, queue_changed))
}

/// Waveform peaks of one channel as raw bytes (one byte per 20 ms, square-root companded).
#[tauri::command]
pub fn read_peaks(state: State<'_, AppState>, id: String, slot: usize, right: bool) -> CmdResult<tauri::ipc::Response> {
    let dir = state.store.dir(&id).map_err(err)?;
    let bytes = std::fs::read(dir.join(files::peaks(slot, right))).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Offset between the two recordings of a project: `file2_time = file1_time + offset`.
/// `None` when they cannot be aligned.
#[tauri::command]
pub async fn quick_sync(state: State<'_, AppState>, id: String) -> CmdResult<Option<f64>> {
    let project = state.store.load(&id).map_err(err)?;
    let dir = state.store.dir(&id).map_err(err)?;
    let (Some(a), Some(b)) = (project.source(0), project.source(1)) else { return Ok(None) };
    let (d1, d2) = (a.duration, b.duration);
    tauri::async_runtime::spawn_blocking(move || {
        use pt_core::fsutil::pcm_read;
        use pt_core::sync::{estimate, Track};
        let read = |slot: usize| {
            let path = dir.join(files::pcm(slot, false));
            move |start: i64, len: usize| -> anyhow::Result<Vec<f32>> {
                if start >= 0 {
                    return pcm_read(&path, start as u64, len);
                }
                let skip = ((-start) as usize).min(len);
                let mut out = vec![0f32; skip];
                out.extend(pcm_read(&path, 0, len - skip)?);
                Ok(out)
            }
        };
        let (mut r1, mut r2) = (read(0), read(1));
        let mut t1 = Track { read: &mut r1, start: 0.0, end: d1 };
        let mut t2 = Track { read: &mut r2, start: 0.0, end: d2 };
        Ok(estimate(&mut t1, &mut t2, |_| {}).ok().map(|(_, report)| report.offset))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn load_transcript(state: State<'_, AppState>, id: String) -> CmdResult<Transcript> {
    let dir = state.store.dir(&id).map_err(err)?;
    pt_core::fsutil::read_json(&dir.join(files::TRANSCRIPT)).map_err(err)
}

/// Autosave: every edit ends up here within moments. The write is atomic, so a crash never
/// leaves a half-written transcript.
#[tauri::command]
pub fn save_transcript(state: State<'_, AppState>, id: String, transcript: Transcript) -> CmdResult<()> {
    save_transcript_inner(&state, &id, &transcript)
}

pub(crate) fn save_transcript_inner(state: &AppState, id: &str, transcript: &Transcript) -> CmdResult<()> {
    let lock = state.store.lock(id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let dir = state.store.dir(id).map_err(err)?;
    if !dir.join(files::PROJECT).exists() {
        return Err("this project no longer exists".into());
    }
    pt_core::fsutil::write_json(&dir.join(files::TRANSCRIPT), transcript).map_err(err)
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AnonymizeRule {
    pub(crate) find: String,
    pub(crate) replace: String,
}

/// Editor state that belongs to a project but is not transcript text.
#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProjectExtras {
    pub(crate) anonymize: Vec<AnonymizeRule>,
    custom_tags: Vec<String>,
    /// Built-in labels the researcher removed from this interview's list.
    hidden_tags: Vec<String>,
    /// Transcript time (seconds) up to which the researcher has checked the text against the audio.
    reviewed_until: Option<f64>,
    /// Passages the researcher saved as quotes.
    quotes: Vec<Quote>,
    /// Terms the researcher checked and decided to leave as they are (not identifying), so the
    /// pseudonymisation check does not ask about them again.
    keep_terms: Vec<String>,
    /// The codebook of an interview outside a study (an interview in a study uses the study's).
    pub(crate) codes: Vec<pt_core::study::Code>,
    /// Passages coded with a code.
    pub(crate) codings: Vec<Coding>,
    /// Codes a language model suggested, waiting for the researcher to accept or reject them.
    pub(crate) proposals: Vec<Proposal>,
    /// The numbered fragments of the last packages made for a language model, to read its
    /// answers back (the newest last).
    rounds: Vec<Round>,
    /// What was shared with a language model and what came back of it (oldest first). Only the
    /// interface reads it, so it is kept as it comes.
    pub(crate) model_log: Vec<serde_json::Value>,
}

impl ProjectExtras {
    /// A language model was used for coding this interview. "cleared" in the log only says that
    /// every code was deleted, which 1.0.0 also noted for coding done by hand.
    pub(crate) fn used_model(&self) -> bool {
        self.model_log.iter().any(|e| e.get("kind").and_then(|k| k.as_str()) != Some("cleared")) || !self.rounds.is_empty() || !self.proposals.is_empty() || self.codings.iter().any(|c| c.origin == "model")
    }
}

/// A passage coded with a code, anchored in transcript time so it survives editing.
#[derive(Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Coding {
    id: String,
    /// Id of the code.
    pub(crate) code: String,
    s: f64,
    e: f64,
    speaker: String,
    memo: String,
    created_at: u64,
    /// "model" when it came from a language model's suggestion the researcher accepted.
    #[serde(skip_serializing_if = "String::is_empty")]
    origin: String,
    /// Who coded it; "" = the researcher using this copy of the app.
    #[serde(skip_serializing_if = "String::is_empty")]
    coder: String,
    /// The round it was accepted from while it is still in the language model's layer.
    #[serde(skip_serializing_if = "String::is_empty")]
    round: String,
}

/// A code a language model suggested for a fragment.
#[derive(Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Proposal {
    id: String,
    round: String,
    /// The fragment's number in the package.
    n: u32,
    /// Id of an existing code, or empty for a new code the model proposed.
    pub(crate) code: String,
    /// The name of a proposed new code.
    #[serde(skip_serializing_if = "String::is_empty")]
    new_code: String,
    /// The colour fixed for that new code when the answer was read.
    #[serde(skip_serializing_if = "Option::is_none")]
    color: Option<u32>,
    reason: String,
    s: f64,
    e: f64,
    speaker: String,
}

/// A package for a language model: which numbered fragment is which passage.
#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Round {
    id: String,
    created_at: u64,
    fragments: Vec<RoundFragment>,
    /// The parts it was sent in: the first and last fragment number of each.
    parts: Vec<(u32, u32)>,
    /// The speakers whose words were to be coded.
    speakers: Vec<String>,
    /// Codes made when its proposals were accepted.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    created_codes: Vec<String>,
    /// How broadly the model was asked to code ("focused", "normal", "broad").
    #[serde(skip_serializing_if = "Option::is_none")]
    scope: Option<String>,
    /// A round that fills in: the fragments that had no code yet. Only these are read from its
    /// answer; without them every fragment sent as context would be read too.
    #[serde(skip_serializing_if = "Option::is_none")]
    open: Option<Vec<u32>>,
    /// The researcher's extra instruction, as shared.
    #[serde(skip_serializing_if = "String::is_empty")]
    extra: String,
    /// Coded openly although the study had a codebook.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    fresh: bool,
    /// The whole interview coded with the codebook: its layer can replace the earlier ones.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    complete: bool,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RoundFragment {
    n: u32,
    s: f64,
    e: f64,
    speaker: String,
}

/// A saved passage: its text as it was when saved, where it is in the audio, and a note.
#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Quote {
    id: String,
    text: String,
    /// Start and end in transcript time (seconds).
    s: f64,
    e: f64,
    /// Speaker id of the turn the quote starts in.
    speaker: String,
    note: String,
    created_at: u64,
}


#[tauri::command]
pub fn load_extras(state: State<'_, AppState>, id: String) -> CmdResult<ProjectExtras> {
    let dir = state.store.dir(&id).map_err(err)?;
    read_extras(&dir.join(files::EXTRAS))
}

pub(crate) fn read_extras(path: &std::path::Path) -> CmdResult<ProjectExtras> {
    match std::fs::read(path) {
        // Serde also accepts positional arrays for structs. The on-disk format is an object.
        Ok(bytes) if bytes.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'{') => {
            serde_json::from_slice(&bytes).map_err(|e| format!("extras.json: {e}"))
        }
        Ok(_) => Err("extras.json: expected a JSON object".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(ProjectExtras::default()),
        Err(e) => Err(format!("extras.json: {e}")),
    }
}

/// Start again with empty codes, quotes and pseudonyms for an interview whose file with them cannot
/// be read, so its transcript can be used. The damaged file is kept beside it under another name;
/// a file that can be read is never touched.
#[tauri::command]
pub fn set_aside_extras(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    set_aside_extras_inner(&state, &id)
}

fn set_aside_extras_inner(state: &AppState, id: &str) -> CmdResult<()> {
    let lock = state.store.lock(id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    crate::coding_edit::check_pending(state)?;
    let dir = state.store.dir(id).map_err(err)?;
    let path = dir.join(files::EXTRAS);
    if read_extras(&path).is_ok() {
        return Ok(());
    }
    let kept = dir.join(format!("extras-damaged-{}.json", pt_core::fsutil::now_ms()));
    std::fs::rename(&path, &kept).map_err(|e| format!("could not rename {}: {e}", path.display()))
}

#[tauri::command]
pub fn save_extras(state: State<'_, AppState>, id: String, mut extras: ProjectExtras) -> CmdResult<()> {
    save_extras_inner(&state, &id, &mut extras)
}

/// Codes of the interview's own that its passages still use are never dropped by a save that does
/// not know them: an editor that was open while the interview left its study (see
/// `studies::preserve_from_study`). Unless they are in the codebook of the study it is in now.
fn keep_used_codes(state: &AppState, id: &str, saved: Vec<pt_core::study::Code>, extras: &mut ProjectExtras) {
    let uses = |code: &str| extras.codings.iter().any(|c| c.code == code) || extras.proposals.iter().any(|p| p.code == code);
    let known = |list: &[pt_core::study::Code], code: &str| list.iter().any(|c| c.id == code);
    let lost: Vec<&pt_core::study::Code> = saved.iter().filter(|c| uses(&c.id) && !known(&extras.codes, &c.id)).collect();
    if lost.is_empty() {
        return;
    }
    let study = state.store.load(id).ok().and_then(|p| p.study_id).and_then(|s| state.studies.load(&s).ok());
    let in_study = |code: &str| study.as_ref().is_some_and(|s| known(&s.codes, code));
    let needed: Vec<String> = lost.iter().filter(|c| !in_study(&c.id)).flat_map(|c| [c.id.clone(), c.parent.clone()]).collect();
    let kept: Vec<_> = saved.into_iter().filter(|c| needed.contains(&c.id) && !known(&extras.codes, &c.id)).collect();
    extras.codes.extend(kept);
}

fn save_extras_inner(state: &AppState, id: &str, extras: &mut ProjectExtras) -> CmdResult<()> {
    let lock = state.store.lock(id);
    let _guard = lock.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let dir = state.store.dir(id).map_err(err)?;
    // Never recreate files in an interview that was deleted while the editor was flushing.
    if !dir.join(files::PROJECT).exists() {
        return Ok(());
    }
    let path = dir.join(files::EXTRAS);
    crate::coding_edit::check_pending(state)?;
    // Also protect a file that became unreadable after the editor opened.
    let saved = read_extras(&path)?;
    keep_used_codes(state, id, saved.codes, extras);
    pt_core::fsutil::write_json(&path, extras).map_err(err)
}

/// Diagnostics of the last transcription (sync and speaker-separation quality).
#[tauri::command]
pub fn load_report(state: State<'_, AppState>, id: String) -> CmdResult<Option<serde_json::Value>> {
    let dir = state.store.dir(&id).map_err(err)?;
    Ok(pt_core::fsutil::read_json(&dir.join(pt_core::pipeline::REPORT_FILE)).ok())
}

/// Write an exported document to the location the user chose (folders are created as needed).
#[tauri::command]
pub fn write_file(path: String, bytes: Vec<u8>) -> CmdResult<()> {
    let path = std::path::Path::new(&path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("could not create {}: {e}", parent.display()))?;
    }
    pt_core::fsutil::write_atomic(path, &bytes).map_err(err)
}

/// The original recording of an interview (the main one), if it is still there. An interview
/// recorded in the app has no path to an original: its only copy is in the interview's folder.
pub(crate) fn original_file(state: &AppState, project: &Project) -> Option<PathBuf> {
    let source = project.sources.iter().flatten().next()?;
    let from = if source.original_path.is_empty() {
        state.store.dir(&project.id).ok()?.join(crate::recording::RECORDING_FILE)
    } else {
        PathBuf::from(&source.original_path)
    };
    from.is_file().then_some(from)
}

/// Copy the original recording of an interview (the main one) to `dest`, for analysis software
/// that links the transcript to the recording. Returns false when the original is gone.
#[tauri::command]
pub async fn copy_original(state: State<'_, AppState>, id: String, dest: String) -> CmdResult<bool> {
    let project = state.store.load(&id).map_err(err)?;
    let Some(from) = original_file(&state, &project) else { return Ok(false) };
    let to = PathBuf::from(dest);
    tauri::async_runtime::spawn_blocking(move || -> CmdResult<bool> {
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("could not create {}: {e}", parent.display()))?;
        }
        std::fs::copy(&from, &to).map_err(|e| format!("could not copy {}: {e}", from.display()))?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Cut a passage out of an interview's playback audio into its own file (for quotes). `start`
/// and `end` are seconds on the transcript's timeline; `dest` ends in .m4a (AAC), .mp3 or .wav.
/// Re-encodes, so the cut is exact rather than snapped to the nearest audio frame. With `voice`
/// ("tv", "tv-low", "tv-high", "neutral" or "whisper"), the voice is disguised (see
/// `pt_core::disguise`); `bleeps` are spans (transcript timeline) to beep out, such as
/// pseudonymised names.
#[tauri::command]
pub async fn export_clip(
    state: State<'_, AppState>,
    id: String,
    start: f64,
    end: f64,
    dest: String,
    voice: Option<String>,
    bleeps: Option<Vec<(f64, f64)>>,
) -> CmdResult<()> {
    let source = playback_of(&state, &id)?;
    let (start, end) = passage(start, end)?;
    let to = PathBuf::from(dest);
    tauri::async_runtime::spawn_blocking(move || cut_clip(&source, &to, start, end, voice.as_deref(), &bleeps.unwrap_or_default()))
        .await
        .map_err(|e| e.to_string())?
}

fn playback_of(state: &AppState, id: &str) -> CmdResult<PathBuf> {
    let source = state.store.dir(id).map_err(err)?.join(pt_core::pipeline::PLAYBACK_FILE);
    if source.is_file() { Ok(source) } else { Err("this interview has no playback audio".into()) }
}

fn passage(start: f64, end: f64) -> CmdResult<(f64, f64)> {
    if !start.is_finite() || !end.is_finite() {
        return Err("the passage time is not valid".into());
    }
    let start = start.max(0.0);
    if end > start { Ok((start, end)) } else { Err("the passage is empty".into()) }
}

/// How the start of a passage sounds in a disguised voice, as a .wav for the player: to choose a
/// voice by ear before exporting. The shifts are drawn again for the export.
#[tauri::command]
pub async fn preview_clip(
    state: State<'_, AppState>,
    id: String,
    start: f64,
    end: f64,
    voice: Option<String>,
    bleeps: Option<Vec<(f64, f64)>>,
) -> CmdResult<tauri::ipc::Response> {
    let source = playback_of(&state, &id)?;
    let (start, end) = passage(start, end)?;
    let end = end.min(start + 15.0);
    // In memory only: no file of it is written anywhere.
    tauri::async_runtime::spawn_blocking(move || heard(&source, start, end, voice.as_deref(), &bleeps.unwrap_or_default()).map(tauri::ipc::Response::new))
        .await
        .map_err(|e| e.to_string())?
}

/// A passage as the bytes of a .wav file.
fn heard(source: &std::path::Path, start: f64, end: f64, voice: Option<&str>, bleeps: &[(f64, f64)]) -> CmdResult<Vec<u8>> {
    const RATE: u32 = pt_core::disguise::RATE;
    let sound = render_clip(source, start, end, voice, bleeps, |cmd| {
        cmd.args(["-ar", &RATE.to_string(), "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1"]);
    })?;
    let n = sound.len() as u32;
    let mut wav = Vec::with_capacity(44 + sound.len());
    for part in [&b"RIFF"[..], &(36 + n).to_le_bytes(), b"WAVEfmt ", &16u32.to_le_bytes(), &1u16.to_le_bytes(), &1u16.to_le_bytes()] {
        wav.extend_from_slice(part);
    }
    for part in [&RATE.to_le_bytes()[..], &(RATE * 2).to_le_bytes(), &2u16.to_le_bytes(), &16u16.to_le_bytes(), b"data", &n.to_le_bytes()] {
        wav.extend_from_slice(part);
    }
    wav.extend_from_slice(&sound);
    Ok(wav)
}

fn cut_clip(source: &std::path::Path, to: &std::path::Path, start: f64, end: f64, voice: Option<&str>, bleeps: &[(f64, f64)]) -> CmdResult<()> {
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("could not create {}: {e}", parent.display()))?;
    }
    let ext = to.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let made = render_clip(source, start, end, voice, bleeps, |cmd| {
        match ext.as_str() {
            "wav" => cmd.args(["-c:a", "pcm_s16le"]),
            // 44.1 kHz: some players handle MP3 at the app's 16 kHz badly.
            "mp3" => cmd.args(["-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k"]),
            _ => cmd.args(["-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"]),
        };
        cmd.arg(to);
    });
    if made.is_err() {
        // FFmpeg leaves an empty file behind, which would look like an exported quote.
        let _ = std::fs::remove_file(to);
    }
    made.map(|_| ())
}

/// The passage, in one channel, with the disguised voice and the beeps, to where `output` (FFmpeg's
/// last arguments) sends it; what goes to `pipe:1` comes back.
fn render_clip(
    source: &std::path::Path,
    start: f64,
    end: f64,
    voice: Option<&str>,
    bleeps: &[(f64, f64)],
    output: impl FnOnce(&mut std::process::Command),
) -> CmdResult<Vec<u8>> {
    use pt_core::{clean, disguise, ffmpeg};
    let how: Option<disguise::Disguise> = voice.map(|v| v.parse().map_err(err)).transpose()?;
    // FFmpeg spreads one channel over two at 0.707 each; taken back, so the original stays as loud.
    let one = ffmpeg::probe(source).ok().and_then(|p| p.audio).is_some_and(|a| a.split(',').any(|f| f.trim() == "mono"));
    let gain = if one { std::f32::consts::SQRT_2 } else { 1.0 };
    // The quote as one microphone: two are lined up first, not just added.
    let listen = |start: f64, seconds: f64| -> CmdResult<Vec<f32>> {
        let opts = ffmpeg::DecodeOpts {
            channels: vec![ffmpeg::Channel::Left, ffmpeg::Channel::Right],
            ..ffmpeg::DecodeOpts::mono(ffmpeg::Channel::Left).range(start, seconds)
        };
        let (mut left, mut right) = (Vec::new(), Vec::new());
        ffmpeg::decode_stream(source, &opts, |block| {
            for pair in block.chunks_exact(2) {
                left.push(pair[0] * gain);
                right.push(pair[1] * gain);
            }
            true
        })
        .map_err(|e| format!("FFmpeg could not cut the passage: {e:#}"))?;
        Ok(clean::one_microphone(&left, &right))
    };
    let mut samples = listen(start, end - start)?;
    // The original voice stays the recording as it is; a disguise is easier to follow with less noise
    // under it. What the noise is, is heard in the twenty seconds around the quote.
    if let Some(how) = how {
        let from = (start - 20.0).max(0.0);
        let around = listen(from, end - from + 20.0)?;
        samples = disguise::disguise(&clean::less_noise(&samples, &around, clean::QUOTE_NOISE), how, pt_core::fsutil::random_bytes());
    }
    let mut cmd = ffmpeg::ffmpeg_command();
    cmd.args(["-y", "-f", "f32le", "-ar", &disguise::RATE.to_string(), "-ac", "1", "-i", "pipe:0"]);
    let filters = bleep_filter(bleeps, start, end, voice.is_some());
    if let Some(filters) = filters {
        cmd.arg("-af").arg(filters);
    }
    // The filters leave one channel, but aeval (the beeps) passes it on as "1 channels", without
    // saying which, and the AAC encoder (.m4a) refuses that. Naming it here settles it.
    cmd.args(["-ac", "1"]);
    output(&mut cmd);
    ffmpeg::feed_mono(cmd, &samples).map_err(|e| format!("FFmpeg could not cut the passage: {e:#}"))
}

/// How far the beep starts before the word's recognised start, and ends before its recognised
/// end (seconds). The recogniser's word times run slightly late: with the beep exactly on them,
/// the start of a name was audible and the beep ran on after it (heard in a test on Windows,
/// November 2026), so the beep is moved forward on both sides.
const BLEEP_LEAD: f64 = 0.15;
const BLEEP_END_EARLY: f64 = 0.02;

/// Save the interview's playback audio next to an exported transcript: trimmed and, for two
/// recordings, aligned, so the transcript's times match it when both are imported into MAXQDA,
/// ATLAS.ti or NVivo. Two microphones are mixed into one channel (in the app each speaker has
/// a side, which sounds odd in other programs). `dest` ends in .mp3, .m4a (AAC) or .wav.
#[tauri::command]
pub async fn export_recording(state: State<'_, AppState>, id: String, dest: String) -> CmdResult<()> {
    let source = state.store.dir(&id).map_err(err)?.join(pt_core::pipeline::PLAYBACK_FILE);
    if !source.is_file() {
        return Err("this interview has no playback audio".into());
    }
    let to = PathBuf::from(dest);
    let ext = to.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || -> CmdResult<()> {
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("could not create {}: {e}", parent.display()))?;
        }
        let mut cmd = pt_core::ffmpeg::ffmpeg_command();
        cmd.arg("-y").arg("-i").arg(&source).args(["-vn", "-ac", "1"]);
        match ext.as_str() {
            "wav" => cmd.args(["-c:a", "pcm_s16le"]),
            // 44.1 kHz: some players and analysis programs handle MP3 at the app's 16 kHz badly.
            "mp3" => cmd.args(["-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k"]),
            _ => cmd.args(["-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart"]),
        };
        let out = cmd.arg(&to).output().map_err(|e| format!("could not start FFmpeg: {e}"))?;
        if !out.status.success() {
            return Err(format!("FFmpeg could not save the audio: {}", String::from_utf8_lossy(&out.stderr).trim()));
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// A beep over each span (seconds on the interview's timeline) of a fragment that starts at
/// `start`: a 1 kHz tone in place of the voice, moved a little forward (see `BLEEP_LEAD`). About
/// as loud as the voice: `loud` for the disguised voices, which are compressed to a high level.
/// None when there is nothing to beep.
fn bleep_filter(spans: &[(f64, f64)], start: f64, end: f64, loud: bool) -> Option<String> {
    let parts: Vec<String> = spans
        .iter()
        .filter(|&&(s, e)| s.is_finite() && e.is_finite())
        .map(|&(s, e)| ((s - start - BLEEP_LEAD).max(0.0), (e - start - BLEEP_END_EARLY).min(end - start)))
        .filter(|(s, e)| e > s)
        .map(|(s, e)| format!("between(t,{s:.3},{e:.3})"))
        .collect();
    if parts.is_empty() {
        return None;
    }
    let level = if loud { 0.18 } else { 0.07 };
    Some(format!("aeval=exprs='if({},{level}*sin(2*PI*1000*t),val(ch))'", parts.join("+")))
}

/// The folder a recording was imported from, if it is still there (exports go next to it).
#[tauri::command]
pub fn source_folder(path: String) -> Option<String> {
    let parent = std::path::Path::new(&path).parent()?;
    parent.is_dir().then(|| parent.to_string_lossy().into_owned())
}

/// Show a file or folder in the system file manager.
#[tauri::command]
pub fn reveal_in_folder(path: String) -> CmdResult<()> {
    let p = std::path::Path::new(&path);
    if !p.exists() {
        return Err("the path does not exist".into());
    }
    #[cfg(target_os = "windows")]
    let result = {
        // Explorer reads its own command line and wants `/select,"C:\a b\c.docx"`. Rust would
        // quote the whole argument instead ("/select,C:\a b\c.docx"), which Explorer does not
        // understand once the path has a space in it (as "<name> - citaten" always has): it then
        // opens the Documents folder. Backslashes only, for the same reason.
        use std::os::windows::process::CommandExt;
        let win = path.replace('/', "\\");
        let arg = if p.is_dir() { format!("\"{win}\"") } else { format!("/select,\"{win}\"") };
        std::process::Command::new("explorer").raw_arg(arg).spawn()
    };
    #[cfg(target_os = "macos")]
    let result = if p.is_dir() {
        std::process::Command::new("open").arg(p).spawn()
    } else {
        std::process::Command::new("open").arg("-R").arg(p).spawn()
    };
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let result = std::process::Command::new("xdg-open").arg(if p.is_dir() { p } else { p.parent().unwrap_or(p) }).spawn();
    result.map(|_| ()).map_err(|e| e.to_string())
}

/// Open one of the project's own web pages in the default browser. Only these fixed addresses
/// can be opened, so the frontend cannot use this to open arbitrary links.
#[tauri::command]
pub fn open_project_page(page: String) -> CmdResult<()> {
    let url = match page.as_str() {
        "home" => "https://github.com/bosti-hub/polarity-transcribe",
        "issues" => "https://github.com/bosti-hub/polarity-transcribe/issues",
        "license" => "https://github.com/bosti-hub/polarity-transcribe/blob/main/LICENSE",
        _ => return Err("unknown page".into()),
    };
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("explorer").arg(url).spawn();
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").arg(url).spawn();
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let result = std::process::Command::new("xdg-open").arg(url).spawn();
    result.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{bleep_filter, cut_clip, original_file, ProjectExtras};

    /// Every voice in every format, with and without beeps, through the real FFmpeg: quotes with
    /// beeps could not be saved as .m4a (found in the built app, December 2026). Skipped where
    /// there is no FFmpeg (it is built for releases only).
    #[test]
    fn quotes_can_be_saved_in_every_voice_and_format() {
        if !pt_core::ffmpeg::ffmpeg_command().arg("-version").output().is_ok_and(|o| o.status.success()) {
            eprintln!("no FFmpeg here: skipped");
            return;
        }
        let root = std::env::temp_dir().join(format!("pt-clips-{}", pt_core::study::new_id()));
        std::fs::create_dir_all(&root).unwrap();
        // Two seconds of a tone, two channels at 16 kHz, as playback audio of two microphones.
        let samples: Vec<u8> = (0..32000u32)
            .flat_map(|i| {
                let v = ((i as f32 * 0.09).sin() * 9000.0) as i16;
                [v.to_le_bytes(), (v / 2).to_le_bytes()].concat()
            })
            .collect();
        let n = samples.len() as u32;
        let mut wav = Vec::new();
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + n).to_le_bytes());
        wav.extend_from_slice(b"WAVEfmt \x10\0\0\0\x01\0\x02\0");
        wav.extend_from_slice(&16000u32.to_le_bytes());
        wav.extend_from_slice(&64000u32.to_le_bytes());
        wav.extend_from_slice(b"\x04\0\x10\0data");
        wav.extend_from_slice(&n.to_le_bytes());
        wav.extend_from_slice(&samples);
        let source = root.join("playback.wav");
        std::fs::write(&source, wav).unwrap();
        for voice in [None, Some("tv"), Some("tv-low"), Some("tv-high"), Some("neutral"), Some("whisper")] {
            for ext in ["wav", "mp3", "m4a"] {
                for bleeps in [&[][..], &[(0.8, 1.2)][..]] {
                    let to = root.join(format!("clip.{ext}"));
                    cut_clip(&source, &to, 0.2, 1.8, voice, bleeps).unwrap_or_else(|e| panic!("{voice:?} {ext} {bleeps:?}: {e}"));
                    assert!(std::fs::metadata(&to).unwrap().len() > 500, "{voice:?} {ext} {bleeps:?}");
                }
            }
        }
        // The original of one microphone is as loud as the recording.
        let single = root.join("single.wav");
        let made = pt_core::ffmpeg::ffmpeg_command().arg("-i").arg(&source).args(["-af", "pan=mono|c0=c0"]).arg(&single).output().unwrap();
        assert!(made.status.success());
        let peak = |wav: &[u8]| wav[44..].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]).unsigned_abs()).max().unwrap();
        let heard = peak(&super::heard(&single, 0.2, 1.8, None, &[]).unwrap());
        assert!(heard.abs_diff(9000) < 200, "9000 became {heard}");
        // To listen to it first: the same as sound in memory, with no file beside the recording.
        for voice in [None, Some("neutral")] {
            let wav = super::heard(&source, 0.2, 1.8, voice, &[(0.8, 1.2)]).unwrap();
            assert_eq!(&wav[..4], b"RIFF");
            assert_eq!(u32::from_le_bytes(wav[40..44].try_into().unwrap()) as usize, wav.len() - 44);
            assert!((wav.len() as f64 / 32_000.0 - 1.6).abs() < 0.1, "{}", wav.len());
        }
        assert!(super::heard(&source, 0.2, 1.8, Some("opera"), &[]).is_err());
        // A fragment that cannot be cut leaves no empty file.
        let to = root.join("none.m4a");
        assert!(cut_clip(&root.join("gone.wav"), &to, 0.0, 1.0, None, &[]).is_err());
        assert!(cut_clip(&root.join("gone.wav"), &to, 0.0, 1.0, Some("tv"), &[]).is_err());
        assert!(cut_clip(&source, &to, 0.0, 1.0, Some("opera"), &[]).is_err());
        assert!(!to.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// A recording made in the app has no original elsewhere: the study export's "copy the
    /// original recordings" found nothing and skipped the only copy.
    #[test]
    fn the_original_of_an_interview_recorded_in_the_app_is_its_recording() {
        use crate::state::AppState;
        use pt_core::stereo::{StereoKind, StereoVerdict};
        let root = std::env::temp_dir().join(format!("pt-original-test-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let mut p = state.store.create("Online interview", pt_core::asr::Language::Nl).unwrap();
        let dir = state.store.dir(&p.id).unwrap();
        let stereo = StereoVerdict {
            kind: StereoKind::Mono,
            confidence: 1.0,
            correlation: 1.0,
            level_diff_db: 0.0,
            left_dominant: 0.0,
            right_dominant: 0.0,
            clipped_left: 0.0,
            clipped_right: 0.0,
            mono_channel: pt_core::ffmpeg::Channel::Mix,
        };
        p.sources = vec![
            Some(pt_core::project::Source {
                file_name: crate::recording::RECORDING_FILE.into(),
                original_path: String::new(),
                duration: 60.0,
                channels: 2,
                gain: 1.0,
                preview_gain: 1.0,
                stereo,
                trim_start: 0.0,
                trim_end: 60.0,
                modified_ms: None,
            }),
            None,
        ];
        assert_eq!(original_file(&state, &p), None, "nothing to copy yet");
        std::fs::write(dir.join(crate::recording::RECORDING_FILE), b"m4a").unwrap();
        assert_eq!(original_file(&state, &p), Some(dir.join(crate::recording::RECORDING_FILE)));

        // An imported recording is copied from where it was imported, never from the folder.
        let elsewhere = root.join("interview.mp3");
        p.sources[0].as_mut().unwrap().original_path = elsewhere.to_string_lossy().into_owned();
        assert_eq!(original_file(&state, &p), None, "the imported file is gone");
        std::fs::write(&elsewhere, b"mp3").unwrap();
        assert_eq!(original_file(&state, &p), Some(elsewhere));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Every field the interface writes into an interview's extras comes back from a save: a
    /// field left out here is dropped without a word (as the rounds' "open" fragments were, so a
    /// fill-in answer read after a restart also read the fragments sent as context). The file is
    /// shared with src/lib/stored.test.ts, which fails to compile when a stored TypeScript type
    /// has a field the file lacks.
    #[test]
    fn extras_keep_every_field_the_interface_writes() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!("../../src/lib/fixtures/stored.json")).unwrap();
        let full = fixture["extras"].clone();
        let extras: ProjectExtras = serde_json::from_value(full.clone()).unwrap();
        assert_eq!(serde_json::to_value(&extras).unwrap(), full);
    }

    #[test]
    fn bleeps_are_relative_to_the_fragment_and_clamped() {
        assert_eq!(bleep_filter(&[], 10.0, 20.0, false), None);
        assert_eq!(bleep_filter(&[(30.0, 31.0)], 10.0, 20.0, false), None);
        assert_eq!(bleep_filter(&[(f64::NAN, 12.0), (11.0, f64::INFINITY)], 10.0, 20.0, false), None);
        let f = bleep_filter(&[(9.5, 10.5), (12.0, 12.4), (19.9, 21.0)], 10.0, 20.0, true).unwrap();
        assert_eq!(f, "aeval=exprs='if(between(t,0.000,0.480)+between(t,1.850,2.380)+between(t,9.750,10.000),0.18*sin(2*PI*1000*t),val(ch))'");
    }

    #[test]
    fn only_missing_extras_default_and_corrupt_data_survives_save() {
        let root = std::env::temp_dir().join(format!("pt-extras-{}", pt_core::study::new_id()));
        let state = crate::state::AppState::new(root.clone()).unwrap();
        let p = state.store.create("Temp", pt_core::asr::Language::Nl).unwrap();
        let path = state.store.dir(&p.id).unwrap().join(super::files::EXTRAS);
        let mut empty = super::read_extras(&path).unwrap();
        super::save_extras_inner(&state, &p.id, &mut empty).unwrap();
        assert!(super::read_extras(&path).is_ok());
        for broken in ["", "{", "null", "[]", r#"{"codings":false}"#] {
            std::fs::write(&path, broken).unwrap();
            assert!(super::read_extras(&path).is_err());
            assert!(super::save_extras_inner(&state, &p.id, &mut empty).is_err());
            assert_eq!(std::fs::read_to_string(&path).unwrap(), broken);
        }
        // The way out: the damaged file is kept under another name, and only a damaged one.
        std::fs::write(&path, "{").unwrap();
        super::set_aside_extras_inner(&state, &p.id).unwrap();
        assert!(!path.exists());
        let kept = |dir: &std::path::Path| {
            let named = |e: &std::fs::DirEntry| e.file_name().to_string_lossy().starts_with("extras-damaged-");
            std::fs::read_dir(dir).unwrap().flatten().filter(named).map(|e| std::fs::read_to_string(e.path()).unwrap()).collect::<Vec<_>>()
        };
        let dir = state.store.dir(&p.id).unwrap();
        assert_eq!(kept(&dir), vec!["{"]);
        super::save_extras_inner(&state, &p.id, &mut empty).unwrap();
        super::set_aside_extras_inner(&state, &p.id).unwrap();
        assert!(path.exists());
        assert_eq!(kept(&dir).len(), 1);
        std::fs::remove_file(&path).unwrap();
        std::fs::create_dir(&path).unwrap();
        assert!(super::read_extras(&path).is_err());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Taking an interview out of its study while it is open in the editor: the backend puts the
    /// study's codes its passages use into extras.json, but the editor still holds the extras it
    /// read before. Its next save (a quote, "checked up to here") dropped those codes again, and the
    /// passages were left with codes that have no name anywhere.
    #[test]
    fn a_save_by_an_open_editor_keeps_the_codes_an_interview_took_out_of_its_study() {
        use pt_core::study::Code;
        let root = std::env::temp_dir().join(format!("pt-extras-moved-{}", pt_core::study::new_id()));
        let state = crate::state::AppState::new(root.clone()).unwrap();
        let mut study = state.studies.create("Study", pt_core::asr::Language::Nl).unwrap();
        study.codes = vec![
            Code { id: "main".into(), name: "Emoties".into(), ..Default::default() },
            Code { id: "sub".into(), name: "Boosheid".into(), parent: "main".into(), ..Default::default() },
        ];
        state.studies.save(&mut study).unwrap();
        let mut p = state.store.create("R01", pt_core::asr::Language::Nl).unwrap();
        p.study_id = Some(study.id.clone());
        state.store.save(&mut p).unwrap();
        let path = state.store.dir(&p.id).unwrap().join(super::files::EXTRAS);
        std::fs::write(&path, r#"{"codings":[{"id":"1","code":"sub"}]}"#).unwrap();

        let mut in_editor = super::read_extras(&path).unwrap();
        // What `update_project` does with a new study id.
        crate::studies::preserve_from_study(&state, &study, &p.id).unwrap();
        state.store.update(&p.id, |p| p.study_id = None).unwrap();
        in_editor.quotes.push(super::Quote { text: "saved in the editor".into(), ..Default::default() });
        super::save_extras_inner(&state, &p.id, &mut in_editor).unwrap();

        let names = || super::read_extras(&path).unwrap().codes.iter().map(|c| c.name.clone()).collect::<Vec<_>>();
        assert_eq!(super::read_extras(&path).unwrap().quotes.len(), 1);
        assert_eq!(names(), ["Emoties", "Boosheid"]);

        // Codes that moved into another study's codebook are not kept twice, and neither is a code
        // deleted with its passages.
        study.id = pt_core::study::new_id();
        state.studies.save(&mut study).unwrap();
        state.store.update(&p.id, |p| p.study_id = Some(study.id.clone())).unwrap();
        in_editor.codes.clear();
        super::save_extras_inner(&state, &p.id, &mut in_editor).unwrap();
        assert!(names().is_empty());
        state.store.update(&p.id, |p| p.study_id = None).unwrap();
        in_editor.codes = study.codes.clone();
        super::save_extras_inner(&state, &p.id, &mut in_editor).unwrap();
        in_editor.codes.pop();
        in_editor.codings.clear();
        super::save_extras_inner(&state, &p.id, &mut in_editor).unwrap();
        assert_eq!(names(), ["Emoties"]);
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Dragging the start trim before transcribing again, and then going back without doing so,
    /// moved every time shown and exported for the transcript that is there.
    #[test]
    fn a_new_start_trim_leaves_the_times_of_the_transcript_there_is() {
        let root = std::env::temp_dir().join(format!("pt-trims-{}", pt_core::study::new_id()));
        let state = crate::state::AppState::new(root.clone()).unwrap();
        let mut p = state.store.create("R01", pt_core::asr::Language::Nl).unwrap();
        p.sources[0] = serde_json::from_value(serde_json::json!({
            "fileName": "rec.m4a", "originalPath": "/rec.m4a", "duration": 600.0, "channels": 1, "trimStart": 5.0, "trimEnd": 600.0,
            "stereo": { "kind": "mono", "confidence": 1.0, "correlation": 1.0, "levelDiffDb": 0.0, "leftDominant": 0.0,
                "rightDominant": 0.0, "clippedLeft": 0.0, "clippedRight": 0.0, "monoChannel": "mix" }
        }))
        .unwrap();
        let trim = |start: f64| vec![super::TrimPatch { slot: 0, start, end: 600.0 }];
        super::set_trims(&mut p, trim(5.0));
        assert_eq!(p.transcript_start, None, "nothing transcribed yet");
        p.status = super::Status::Ready;
        super::set_trims(&mut p, trim(65.0));
        super::set_trims(&mut p, trim(90.0));
        assert_eq!(p.sources[0].as_ref().unwrap().trim_start, 90.0);
        assert_eq!(p.transcript_start, Some(5.0));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn save_extras_does_not_recreate_a_deleted_project() {
        use crate::state::AppState;
        let root = std::env::temp_dir().join(format!("pt-extras-deleted-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Temp", pt_core::asr::Language::Nl).unwrap();
        let dir = state.store.dir(&p.id).unwrap();
        state.store.delete(&p.id).unwrap();
        assert!(super::save_extras_inner(&state, &p.id, &mut ProjectExtras::default()).is_ok());
        assert!(!dir.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn remove_audio_refuses_active_job_and_unqueues_waiting_project() {
        use crate::state::{AppState, JobHandle};
        use std::sync::{atomic::AtomicBool, Arc, Mutex};
        let root = std::env::temp_dir().join(format!("pt-remove-audio-{}", pt_core::study::new_id()));
        let state = AppState::new(root.clone()).unwrap();
        let p = state.store.create("Queued", pt_core::asr::Language::Nl).unwrap();

        // While actively transcribing this interview, removing its audio is rejected.
        *state.job.lock().unwrap() = Some(JobHandle {
            project_id: p.id.clone(),
            cancel: Arc::new(AtomicBool::new(false)),
            last: Arc::new(Mutex::new(None)),
        });
        assert!(super::remove_audio_inner(&state, &p.id, 0).is_err());
        *state.job.lock().unwrap() = None;

        // While queued, removing audio takes the project out of the queue cleanly.
        state.queue.lock().unwrap().push_back(p.id.clone());
        let (_, queue_changed) = super::remove_audio_inner(&state, &p.id, 0).unwrap();
        assert!(queue_changed);
        assert!(state.queue.lock().unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&root);
    }
}

/// The language of the app's own words in a transcript of an interview in a language other
/// than Dutch or English: the interface language.
pub(crate) fn interface_tags(state: &AppState) -> pt_core::TagLanguage {
    pt_core::TagLanguage::from_interface(&state.settings.lock().unwrap().ui_language)
}
