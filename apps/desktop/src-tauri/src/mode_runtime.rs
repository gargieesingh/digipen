//! Runs the mode controller: receives intents and applies the resulting effects.

use std::sync::{
    mpsc::{self, Sender},
    Mutex,
};

use tauri::{AppHandle, Emitter, Manager};

use crate::{
    input,
    mode::{Effect, Intent, ModeController},
    windows_mgr,
};

/// Event sent to every WebView with the new mode name ("draw" or "pass-through").
pub const MODE_CHANGED_EVENT: &str = "mode-changed";

/// Lets the tray and the WebViews send intents to the mode controller.
struct IntentSender(Mutex<Sender<Intent>>);

/// Sends an intent to the mode controller.
pub fn send(app: &AppHandle, intent: Intent) {
    if let Some(sender) = app.try_state::<IntentSender>() {
        if let Ok(sender) = sender.0.lock() {
            let _ = sender.send(intent);
        }
    }
}

/// Called by the toolbar's close (✕) button.
#[tauri::command]
pub fn close_digipen(app: AppHandle) {
    send(&app, Intent::CloseClicked);
}

/// Called by an overlay when a stroke (or drag) starts and ends, so mode changes wait for
/// the stroke to finish instead of cutting it short.
#[tauri::command]
pub fn set_stroke_active(app: AppHandle, active: bool) {
    send(
        &app,
        if active {
            Intent::StrokeStarted
        } else {
            Intent::StrokeEnded
        },
    );
}

/// Starts input monitoring and a thread that turns intents into mode changes.
pub fn start(app: &AppHandle) -> std::io::Result<()> {
    let (intents, received) = mpsc::channel::<Intent>();
    app.manage(IntentSender(Mutex::new(intents.clone())));
    let app = app.clone();
    std::thread::Builder::new()
        .name("digipen-mode".into())
        .spawn(move || {
            let mut controller = ModeController::default();
            for intent in received {
                for effect in controller.handle(intent) {
                    apply(&app, effect);
                }
            }
        })?;
    input::start(intents);
    Ok(())
}

fn apply(app: &AppHandle, effect: Effect) {
    match effect {
        Effect::SetClickThrough(click_through) => {
            if let Err(err) = windows_mgr::set_overlays_click_through(app, click_through) {
                eprintln!("DigiPen: failed to update overlay click-through: {err}");
            }
            // In draw mode Esc belongs to DigiPen; otherwise it goes to apps.
            input::set_escape_captured(!click_through);
        }
        Effect::ShowToolbar => {
            if let Err(err) = windows_mgr::show_toolbar(app) {
                eprintln!("DigiPen: failed to show the toolbar: {err}");
            }
        }
        Effect::HideToolbar => windows_mgr::hide_toolbar(app),
        Effect::DestroyWindows => windows_mgr::destroy_all(app),
        Effect::CreateWindows => {
            if let Err(err) = windows_mgr::create_all(app) {
                eprintln!("DigiPen: failed to create windows: {err}");
            }
        }
        Effect::SetHotkeysEnabled(enabled) => input::set_hotkeys_enabled(enabled),
        Effect::EmitModeChanged(mode) => {
            if let Err(err) = app.emit(MODE_CHANGED_EVENT, mode.as_str()) {
                eprintln!("DigiPen: failed to emit mode change: {err}");
            }
        }
    }
}
