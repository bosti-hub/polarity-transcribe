//! Polarity Transcribe desktop shell: wires the engine (`pt-core`) to the web UI.

mod batch;
mod coding_edit;
mod commands;
mod diagnostics;
mod jobs;
mod manual;
#[cfg(target_os = "macos")]
mod menu;
mod models;
mod package;
mod recording;
mod share;
mod startup;
mod state;
mod studies;
mod voices;
mod watch;

use state::AppState;
use tauri::Manager;

/// Short build identifier from git (set in `build.rs`), shown in the macOS About panel and
/// System information alongside the version, matching Settings.
pub(crate) fn build_label() -> Option<String> {
    format_build_label(env!("PT_BUILD_NUMBER"), env!("PT_BUILD_COMMIT"), env!("PT_BUILD_DIRTY") == "1")
}

fn format_build_label(number: &str, commit: &str, dirty: bool) -> Option<String> {
    let n: u64 = number.trim().parse().ok().filter(|&n| n > 0)?;
    let commit = commit.trim();
    if commit.is_empty() {
        Some(format!("build {n}"))
    } else {
        let mark = if dirty { "*" } else { "" };
        Some(format!("build {n} · {commit}{mark}"))
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // First, before anything opens the data folder: a second start (a double click too
        // many, or the Store build next to the installer build, which share the folder) only
        // brings the open window forward, so two processes never write the same projects.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Local (non-roaming) app data: interview audio must never sync to a university
            // roaming profile.
            let data_dir = app.path().app_local_data_dir()?;
            let state = startup::open(data_dir);
            state.store.sweep();
            #[cfg(target_os = "macos")]
            {
                let dutch = state.settings.lock().map(|s| s.ui_language == "nl").unwrap_or(false);
                let menu = menu::build(app.handle(), dutch)?;
                app.set_menu(menu)?;
                app.on_menu_event(|app, event| menu::handle(app, event.id().as_ref()));
            }
            app.manage(state);
            // Only now ("create": false in tauri.conf.json): while `startup::open` asks what to do,
            // Windows keeps handling the window's messages, so a page that was already there asked
            // for its settings too early, got an error and never tried again.
            let window = app.config().app.windows.first().cloned().ok_or("no window in tauri.conf.json")?;
            tauri::WebviewWindowBuilder::from_config(app.handle(), &window)?.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            coding_edit::apply_coding_edit,
            commands::app_info,
            commands::get_settings,
            commands::set_settings,
            commands::list_projects,
            commands::create_project,
            commands::get_project,
            commands::update_project,
            commands::delete_project,
            commands::import_audio,
            commands::cancel_import,
            commands::remove_audio,
            commands::read_peaks,
            commands::quick_sync,
            commands::load_transcript,
            commands::save_transcript,
            commands::load_extras,
            commands::save_extras,
            commands::set_aside_extras,
            commands::load_report,
            commands::write_file,
            batch::list_media,
            batch::media_info,
            batch::embed_subtitles,
            batch::files_exist,
            watch::file_stamps,
            watch::load_watch_memory,
            watch::save_watch_memory,
            watch::forget_watch_memory,
            manual::load_manual,
            manual::save_manual,
            manual::import_text_project,
            manual::read_file_bytes,
            manual::save_before_import,
            manual::undo_import,
            manual::has_before_import,
            commands::copy_original,
            commands::export_clip,
            commands::preview_clip,
            commands::export_recording,
            commands::reveal_in_folder,
            commands::source_folder,
            commands::open_project_page,
            diagnostics::system_info,
            share::export_archive,
            share::import_archive,
            share::add_demo,
            share::has_demo,
            models::list_models,
            models::download_model,
            models::cancel_download,
            models::delete_model,
            models::import_model,
            jobs::start_job,
            jobs::queue_jobs,
            jobs::job_queue,
            studies::list_studies,
            studies::create_study,
            studies::update_study,
            studies::delete_study,
            studies::save_participant,
            studies::delete_participant,
            jobs::cancel_job,
            jobs::job_status,
            voices::voice_overview,
            voices::learn_voices,
            voices::apply_voices,
            voices::forget_voices,
            recording::recording_devices,
            recording::start_recording,
            recording::switch_recording_microphone,
            recording::recording_status,
            recording::play_test_tone,
            recording::stop_recording,
            recording::discard_recording,
            recording::recover_recordings,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Polarity Transcribe")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { .. } = event {
                // Ask a running transcription to stop; its progress is already on disk.
                jobs::stop_all(&app.state::<AppState>());
                // A recording is kept and becomes an interview at the next start.
                recording::stop_on_exit(&app.state::<AppState>());
                pt_core::subtitles::close();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::format_build_label;

    #[test]
    fn build_label_formats_number_commit_and_dirty_flag() {
        assert_eq!(format_build_label("142", "abc1234", false).as_deref(), Some("build 142 · abc1234"));
        assert_eq!(format_build_label("142", "abc1234", true).as_deref(), Some("build 142 · abc1234*"));
        assert_eq!(format_build_label("142", "", false).as_deref(), Some("build 142"));
        assert_eq!(format_build_label("0", "abc1234", false), None);
        assert_eq!(format_build_label("", "", false), None);
    }
}
