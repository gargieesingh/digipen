//! Runs the mode controller: receives intents and applies the resulting effects.

use std::{
    sync::{
        atomic::{AtomicU64, Ordering},
        mpsc::{self, Sender},
        Mutex,
    },
    time::{Duration, Instant},
};

use tauri::{AppHandle, Emitter, Manager};

use crate::{
    history, input,
    mode::{Effect, Intent, ModeController},
    selection, telemetry, windows_mgr,
};

/// Event sent to every WebView with the new mode name ("draw" or "pass-through").
pub const MODE_CHANGED_EVENT: &str = "mode-changed";
/// Event sent to every WebView when Shift is pressed or released.
pub const SHIFT_CHANGED_EVENT: &str = "shift-changed";

/// How long Alt must be held on its own before it means "draw". Short enough to feel
/// instant, long enough that Alt+Tab and other Alt shortcuts never flash the toolbar.
const ALT_HOLD_DELAY: Duration = Duration::from_millis(200);

/// Bumped on every Alt press, release and combo, so a stale hold timer does nothing.
static ALT_GENERATION: AtomicU64 = AtomicU64::new(0);

/// The current mode name, for windows that start after the last mode-changed event.
static CURRENT_MODE: Mutex<&str> = Mutex::new("pass-through");

/// Returns the current mode ("draw", "pass-through" or "closed").
#[tauri::command]
pub fn get_mode() -> &'static str {
    CURRENT_MODE.lock().map(|m| *m).unwrap_or("pass-through")
}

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

/// Native WebView pen input is a second device signal, in case the driver did not
/// mark its compatibility mouse event as pen input.
#[tauri::command]
pub fn report_pen_seen() {
    input::note_pen();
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
    let timer_sender = intents.clone();
    std::thread::Builder::new()
        .name("digipen-mode".into())
        .spawn(move || {
            let mut controller = ModeController::default();
            let mut mouse_deadline = None;
            while let Some(intent) = next_intent(&received, &mut mouse_deadline) {
                // Forwarded to the WebViews; they never change the mode.
                match intent {
                    Intent::ShiftChanged(down) => {
                        let _ = app.emit(SHIFT_CHANGED_EVENT, down);
                        continue;
                    }
                    Intent::DeleteSelection => {
                        selection::request_delete(&app);
                        continue;
                    }
                    _ => {}
                }
                track_alt_hold(intent, &timer_sender);
                let effects = controller.handle(intent);
                if let Ok(mut mode) = CURRENT_MODE.lock() {
                    *mode = controller.mode().as_str();
                }
                for effect in effects {
                    apply(&app, effect);
                }
            }
        })?;
    input::start(intents);
    Ok(())
}

// Some tablets report both a pen and an untagged mouse, even via Raw Input.
// Delay only the exit. Pen, keyboard, contact and safety events stay responsive.
// Drain queued events before a timeout so a busy window thread cannot replay
// a backlog of short pen/mouse oscillations as visible toolbar transitions.
const MOUSE_SETTLE: Duration = Duration::from_millis(100);

fn next_intent(queue: &mpsc::Receiver<Intent>, deadline: &mut Option<Instant>) -> Option<Intent> {
    loop {
        let event = if let Some(end) = *deadline {
            match queue.recv_timeout(end.saturating_duration_since(Instant::now())) {
                Ok(event) => event,
                Err(mpsc::RecvTimeoutError::Disconnected) => return None,
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    *deadline = None;
                    return Some(Intent::MouseSeen);
                }
            }
        } else {
            queue.recv().ok()?
        };
        match event {
            Intent::MouseSeen => {
                deadline.get_or_insert_with(|| Instant::now() + MOUSE_SETTLE);
            }
            Intent::PenSeen | Intent::CloseClicked | Intent::Escape | Intent::HideFromTray => {
                *deadline = None;
                return Some(event);
            }
            _ => return Some(event),
        }
    }
}

/// Turns "Alt pressed" into "Alt held" after `ALT_HOLD_DELAY`, unless Alt was released or
/// combined with another key in the meantime.
fn track_alt_hold(intent: Intent, sender: &Sender<Intent>) {
    match intent {
        Intent::AltDown => {
            let generation = ALT_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
            let sender = sender.clone();
            std::thread::spawn(move || {
                std::thread::sleep(ALT_HOLD_DELAY);
                if ALT_GENERATION.load(Ordering::SeqCst) == generation {
                    let _ = sender.send(Intent::AltHold);
                }
            });
        }
        Intent::AltUp | Intent::AltCombo => {
            ALT_GENERATION.fetch_add(1, Ordering::SeqCst);
        }
        _ => {}
    }
}

fn apply(app: &AppHandle, effect: Effect) {
    match effect {
        Effect::SetClickThrough(click_through) => {
            if let Err(err) = windows_mgr::set_overlays_click_through(app, click_through) {
                eprintln!("DigiPen: failed to update overlay click-through: {err}");
                #[cfg(target_os = "linux")]
                std::process::exit(1);
                #[cfg(windows)]
                if !click_through {
                    // Restore all monitors even if only one failed to enter draw mode.
                    let _ = windows_mgr::set_overlays_click_through(app, true);
                    send(app, Intent::HideFromTray);
                    input::set_escape_captured(false);
                    return;
                }
            }
            // In draw mode Esc belongs to DigiPen; otherwise it goes to apps.
            input::set_escape_captured(!click_through);
        }
        Effect::ShowToolbar => {
            if let Err(err) = windows_mgr::show_toolbar(app) {
                eprintln!("DigiPen: failed to show the toolbar: {err}");
                #[cfg(windows)]
                send(app, Intent::HideFromTray);
                #[cfg(target_os = "linux")]
                std::process::exit(1);
            }
        }
        Effect::HideToolbar => windows_mgr::hide_toolbar(app),
        Effect::DestroyWindows => {
            windows_mgr::destroy_all(app);
            // The ink is gone, so nothing is left to undo or select.
            history::clear(app);
            selection::clear(app);
        }
        Effect::CreateWindows => {
            if let Err(err) = windows_mgr::create_all(app) {
                eprintln!("DigiPen: failed to create windows: {err}");
                #[cfg(target_os = "linux")]
                std::process::exit(1);
            }
        }
        Effect::SetHotkeysEnabled(enabled) => {
            input::set_hotkeys_enabled(enabled);
            if !enabled {
                // The windows (and any text box) are gone.
                input::set_text_editing(false);
            }
        }
        Effect::SuppressAltMenu => input::suppress_alt_menu(),
        Effect::EmitModeChanged(mode) => {
            if let crate::mode::Mode::Draw(reason) = mode {
                telemetry::track(&format!("draw-mode:{reason:?}").to_lowercase());
            }
            if let Err(err) = app.emit(MODE_CHANGED_EVENT, mode.as_str()) {
                eprintln!("DigiPen: failed to emit mode change: {err}");
            }
        }
    }
}

#[cfg(test)]
mod switch_tests {
    use super::*;

    #[test]
    fn interleaved_tablet_reports_do_not_flash_the_toolbar() {
        let (tx, rx) = mpsc::channel();
        let mut deadline = None;
        let mut mode = ModeController::default();
        mode.handle(Intent::PenSeen);
        for _ in 0..1000 {
            tx.send(Intent::MouseSeen).unwrap();
            tx.send(Intent::PenSeen).unwrap();
            let intent = next_intent(&rx, &mut deadline).unwrap();
            assert!(mode.handle(intent).is_empty());
            assert!(deadline.is_none());
        }
        tx.send(Intent::MouseSeen).unwrap();
        tx.send(Intent::StrokeEnded).unwrap();
        assert_eq!(next_intent(&rx, &mut deadline), Some(Intent::StrokeEnded));
        assert!(deadline.is_some());
        deadline = Some(Instant::now());
        assert_eq!(next_intent(&rx, &mut deadline), Some(Intent::MouseSeen));
        assert!(deadline.is_none());
    }

    #[test]
    fn escape_bypasses_pending_mouse_exit() {
        let (tx, rx) = mpsc::channel();
        tx.send(Intent::MouseSeen).unwrap();
        tx.send(Intent::Escape).unwrap();
        let mut deadline = None;
        assert_eq!(next_intent(&rx, &mut deadline), Some(Intent::Escape));
        assert!(deadline.is_none());
    }
}
