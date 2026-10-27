mod input;
mod mode;
mod mode_runtime;
mod platform;
mod tray;
mod windows_mgr;

use tauri::RunEvent;

pub fn run() {
    tauri::Builder::default()
        // A second launch must not start a second DigiPen.
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .invoke_handler(tauri::generate_handler![mode_runtime::close_digipen])
        .setup(|app| {
            mode_runtime::start(app.handle())?;
            tray::create(app.handle())?;
            windows_mgr::create_all(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build DigiPen")
        .run(|_app, event| {
            // DigiPen lives in the tray: closing every window must not quit the app.
            // Only an explicit exit (tray "Quit") carries an exit code.
            if let RunEvent::ExitRequested {
                code: None, api, ..
            } = event
            {
                api.prevent_exit();
            }
        });
}
