mod history;
mod ink;
mod input;
mod mode;
mod mode_runtime;
mod platform;
mod screenshot;
mod selection;
mod text_input;
mod tool_state;
mod tray;
mod windows_mgr;

use tauri::RunEvent;

pub fn run() {
    tauri::Builder::default()
        // A second launch must not start a second DigiPen.
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .manage(tool_state::SharedToolState::default())
        .manage(history::SharedHistory::default())
        .manage(selection::SharedSelection::default())
        .invoke_handler(tauri::generate_handler![
            mode_runtime::close_digipen,
            mode_runtime::set_stroke_active,
            tool_state::get_tool_state,
            tool_state::update_tool_state,
            windows_mgr::resize_toolbar,
            history::history_push,
            history::undo,
            history::redo,
            history::get_history_state,
            selection::set_selection_active,
            selection::delete_selection,
            text_input::begin_text_input,
            text_input::end_text_input,
            ink::clear_all_ink,
            screenshot::screenshot,
        ])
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
