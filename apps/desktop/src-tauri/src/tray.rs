//! The tray icon (under "Show hidden icons") and its menu.

use serde_json::{json, Map, Value};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Manager, Wry,
};

use crate::{
    autostart, ink,
    mode::Intent,
    mode_runtime,
    settings::{SettingsStore, Smoothing},
    telemetry, tool_state,
};

const SHOW_TOOLBAR: &str = "show-toolbar";
const HIDE_TOOLBAR: &str = "hide-toolbar";
const HIDE_INK: &str = "hide-ink";
const CLEAR_ALL: &str = "clear-all";
const PRESSURE: &str = "pressure";
const SMOOTHING_PREFIX: &str = "smoothing-";
const AUTOSTART: &str = "autostart";
const TELEMETRY: &str = "telemetry";
const QUIT: &str = "quit";
#[cfg(target_os = "linux")]
const COPY_DIAGNOSTICS: &str = "copy-diagnostics";

/// Menu items whose check marks follow DigiPen's state.
struct TrayItems {
    hide_ink: CheckMenuItem<Wry>,
    pressure: CheckMenuItem<Wry>,
    start_with_windows: CheckMenuItem<Wry>,
    send_reports: CheckMenuItem<Wry>,
    smoothing: Vec<(Smoothing, CheckMenuItem<Wry>)>,
}

/// Creates the tray icon that keeps DigiPen reachable from "Show hidden icons".
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let settings = app.state::<SettingsStore>().get();

    let show = MenuItem::with_id(app, SHOW_TOOLBAR, "Show toolbar", true, None::<&str>)?;
    let hide = MenuItem::with_id(app, HIDE_TOOLBAR, "Hide toolbar", true, None::<&str>)?;
    let hide_ink = CheckMenuItem::with_id(app, HIDE_INK, "Hide ink", true, false, None::<&str>)?;
    let clear = MenuItem::with_id(app, CLEAR_ALL, "Clear all", true, None::<&str>)?;
    let pressure = CheckMenuItem::with_id(
        app,
        PRESSURE,
        "Pressure sensitivity",
        true,
        settings.pressure_enabled,
        None::<&str>,
    )?;
    let smoothing = Smoothing::ALL
        .into_iter()
        .map(|level| {
            CheckMenuItem::with_id(
                app,
                format!("{SMOOTHING_PREFIX}{}", level.as_str()),
                level.label(),
                true,
                level == settings.smoothing,
                None::<&str>,
            )
            .map(|item| (level, item))
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    let smoothing_refs: Vec<&dyn tauri::menu::IsMenuItem<Wry>> = smoothing
        .iter()
        .map(|(_, item)| item as &dyn tauri::menu::IsMenuItem<Wry>)
        .collect();
    let smoothing_menu = Submenu::with_items(app, "Smoothing", true, &smoothing_refs)?;
    let start_with_windows = CheckMenuItem::with_id(
        app,
        AUTOSTART,
        if cfg!(target_os = "linux") {
            "Start at login"
        } else {
            "Start with Windows"
        },
        true,
        settings.autostart,
        None::<&str>,
    )?;
    let send_reports = CheckMenuItem::with_id(
        app,
        TELEMETRY,
        "Send usage & crash reports",
        true,
        settings.telemetry,
        None::<&str>,
    )?;
    #[cfg(target_os = "linux")]
    let diagnostics = MenuItem::with_id(
        app,
        COPY_DIAGNOSTICS,
        "Copy compatibility diagnostics",
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, QUIT, "Quit DigiPen", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show,
            &hide,
            &PredefinedMenuItem::separator(app)?,
            &hide_ink,
            &clear,
            &PredefinedMenuItem::separator(app)?,
            &pressure,
            &smoothing_menu,
            &start_with_windows,
            &send_reports,
            #[cfg(target_os = "linux")]
            &diagnostics,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    app.manage(TrayItems {
        hide_ink,
        pressure,
        start_with_windows,
        send_reports,
        smoothing,
    });

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("DigiPen")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()));
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

fn on_menu(app: &AppHandle, id: &str) {
    match id {
        SHOW_TOOLBAR => mode_runtime::send(app, Intent::ShowFromTray),
        HIDE_TOOLBAR => mode_runtime::send(app, Intent::HideFromTray),
        HIDE_INK => {
            let hidden = app
                .state::<TrayItems>()
                .hide_ink
                .is_checked()
                .unwrap_or(false);
            tool_state::update(app, object(json!({ "inkVisible": !hidden })));
        }
        CLEAR_ALL => ink::clear_all(app),
        PRESSURE => {
            let enabled = app
                .state::<TrayItems>()
                .pressure
                .is_checked()
                .unwrap_or(true);
            tool_state::update(app, object(json!({ "pressureEnabled": enabled })));
        }
        AUTOSTART => {
            let enabled = app
                .state::<TrayItems>()
                .start_with_windows
                .is_checked()
                .unwrap_or(true);
            autostart::set(app, enabled);
        }
        TELEMETRY => {
            let on = app
                .state::<TrayItems>()
                .send_reports
                .is_checked()
                .unwrap_or(false);
            telemetry::set_enabled(app, on);
        }
        #[cfg(target_os = "linux")]
        COPY_DIAGNOSTICS => {
            if let Err(err) = crate::diagnostics::copy() {
                eprintln!("DigiPen: failed to copy diagnostics: {err}");
            }
        }
        QUIT => app.exit(0),
        _ => {
            if let Some(level) = id.strip_prefix(SMOOTHING_PREFIX).and_then(Smoothing::parse) {
                tool_state::update(app, object(json!({ "smoothing": level.as_str() })));
            }
        }
    }
}

fn object(value: Value) -> Map<String, Value> {
    match value {
        Value::Object(map) => map,
        _ => Map::new(),
    }
}

/// Updates the check marks after any tool-state change (from the tray or the toolbar).
pub fn on_tool_state(app: &AppHandle, state: &Map<String, Value>) {
    let Some(items) = app.try_state::<TrayItems>() else {
        return;
    };
    if let Some(visible) = state.get("inkVisible").and_then(Value::as_bool) {
        let _ = items.hide_ink.set_checked(!visible);
    }
    if let Some(enabled) = state.get("pressureEnabled").and_then(Value::as_bool) {
        let _ = items.pressure.set_checked(enabled);
    }
    if let Some(current) = state
        .get("smoothing")
        .and_then(Value::as_str)
        .and_then(Smoothing::parse)
    {
        for (level, item) in &items.smoothing {
            let _ = item.set_checked(*level == current);
        }
    }
}
