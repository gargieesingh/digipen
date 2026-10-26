//! Global input monitoring. Turns system-wide keyboard and pointer input into mode intents.
//!
//! The hooks only watch for DigiPen's own shortcuts and for which device (pen or mouse) is
//! in use; they never record or store input.

mod keys;
mod pointer;
#[cfg(windows)]
mod windows;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::Sender,
};

use crate::mode::Intent;

/// Whether DigiPen's shortcuts are active. False while DigiPen is closed to the tray.
static HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(true);
/// Whether Esc is currently DigiPen's (true in draw mode). When false, Esc reaches apps.
static ESCAPE_CAPTURED: AtomicBool = AtomicBool::new(false);

/// Starts the global input hooks on their own thread. Intents are sent to `intents`.
pub fn start(intents: Sender<Intent>) {
    #[cfg(windows)]
    windows::start(intents);
    // Linux support comes in v2; without hooks the mode simply never changes.
    #[cfg(not(windows))]
    drop(intents);
}

/// Turns DigiPen's shortcuts on or off. When off, every key reaches apps untouched.
pub fn set_hotkeys_enabled(enabled: bool) {
    HOTKEYS_ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        ESCAPE_CAPTURED.store(false, Ordering::Relaxed);
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
fn hotkeys_enabled() -> bool {
    HOTKEYS_ENABLED.load(Ordering::Relaxed)
}

/// Sets whether Esc is consumed by DigiPen (draw mode) or passed on to apps.
pub fn set_escape_captured(captured: bool) {
    ESCAPE_CAPTURED.store(captured, Ordering::Relaxed);
}

#[cfg_attr(not(windows), allow(dead_code))]
fn escape_captured() -> bool {
    ESCAPE_CAPTURED.load(Ordering::Relaxed)
}
