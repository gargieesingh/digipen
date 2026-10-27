//! Runs the mode controller: receives intents and applies the resulting effects.

use std::sync::mpsc;

use tauri::{AppHandle, Emitter};

use crate::{
    input,
    mode::{Effect, Intent, ModeController},
    windows_mgr,
};

/// Event sent to every WebView with the new mode name ("draw" or "pass-through").
pub const MODE_CHANGED_EVENT: &str = "mode-changed";

/// Starts input monitoring and a thread that turns intents into mode changes.
pub fn start(app: &AppHandle) -> std::io::Result<()> {
    let (intents, received) = mpsc::channel::<Intent>();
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
        Effect::EmitModeChanged(mode) => {
            if let Err(err) = app.emit(MODE_CHANGED_EVENT, mode.as_str()) {
                eprintln!("DigiPen: failed to emit mode change: {err}");
            }
        }
    }
}
