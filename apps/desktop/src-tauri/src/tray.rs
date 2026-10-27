use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle,
};

use crate::{mode::Intent, mode_runtime};

const SHOW_TOOLBAR: &str = "show-toolbar";
const QUIT: &str = "quit";

/// Creates the tray icon that keeps DigiPen reachable from "Show hidden icons".
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let show_toolbar = MenuItem::with_id(app, SHOW_TOOLBAR, "Show toolbar", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit DigiPen", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_toolbar, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("DigiPen")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            SHOW_TOOLBAR => mode_runtime::send(app, Intent::ShowFromTray),
            QUIT => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
