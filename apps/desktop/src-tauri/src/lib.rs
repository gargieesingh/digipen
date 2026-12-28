mod autostart;
#[cfg(target_os = "linux")]
mod diagnostics;
mod history;
mod ink;
mod input;
mod mode;
mod mode_runtime;
mod platform;
mod screenshot;
mod selection;
mod settings;
mod telemetry;
mod text_input;
mod tool_state;
mod tray;
mod updates;
#[cfg(target_os = "linux")]
mod wayland;
mod windows_mgr;

use tauri::{Manager, RunEvent};

pub fn run() {
    #[cfg(target_os = "linux")]
    if std::env::args_os().any(|arg| arg == "--diagnostics") {
        println!("{}", diagnostics::report());
        return;
    }

    #[cfg(target_os = "linux")]
    if platform::linux_session_name() == "wayland"
        && std::env::var("XDG_SESSION_TYPE").as_deref() == Ok("wayland")
    {
        wayland::run();
    }

    #[cfg(target_os = "linux")]
    if let Err(message) = platform::check_session() {
        eprintln!("DigiPen: {message}");
        std::process::exit(1);
    }

    tauri::Builder::default()
        // A second launch must not start a second DigiPen.
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(history::SharedHistory::default())
        .manage(selection::SharedSelection::default())
        .invoke_handler(tauri::generate_handler![
            mode_runtime::close_digipen,
            mode_runtime::set_stroke_active,
            mode_runtime::get_mode,
            mode_runtime::report_pen_seen,
            tool_state::get_tool_state,
            tool_state::update_tool_state,
            windows_mgr::resize_toolbar,
            history::history_push,
            history::history_ready,
            history::undo,
            history::redo,
            history::get_history_state,
            selection::set_selection_active,
            selection::delete_selection,
            text_input::begin_text_input,
            text_input::end_text_input,
            ink::clear_all_ink,
            screenshot::screenshot,
            telemetry::track_usage,
            telemetry::report_error,
        ])
        .setup(|app| {
            let settings = settings::SettingsStore::load(app.handle());
            app.manage(tool_state::SharedToolState::with(
                settings.get().tool_state_patch(),
            ));
            app.manage(settings);
            autostart::apply_saved(app.handle());
            telemetry::init(app.handle());
            // Both Win32 and XI2 can report pen activity during registration.
            // Finish mapping every pass-through surface before enabling capture.
            windows_mgr::create_all(app.handle())?;
            mode_runtime::start(app.handle())?;
            tray::create(app.handle())?;
            updates::schedule(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build DigiPen")
        .run(|_app, event| match event {
            // DigiPen lives in the tray: closing every window must not quit the app.
            // Only an explicit exit (tray "Quit") carries an exit code.
            RunEvent::ExitRequested {
                code: None, api, ..
            } => api.prevent_exit(),
            RunEvent::Exit => {
                #[cfg(target_os = "linux")]
                diagnostics::shutdown();
                telemetry::shutdown();
            }
            _ => {}
        });
}
