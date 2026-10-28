//! Global input monitoring. Turns system-wide keyboard input into mode intents.
//!
//! The hook only watches for DigiPen's own shortcuts; it never records or stores input.

mod keys;
#[cfg(windows)]
mod windows;

use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::Sender,
};

use crate::mode::Intent;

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

/// Sets whether Esc is consumed by DigiPen (draw mode) or passed on to apps.
pub fn set_escape_captured(captured: bool) {
    ESCAPE_CAPTURED.store(captured, Ordering::Relaxed);
}

#[cfg_attr(not(windows), allow(dead_code))]
fn escape_captured() -> bool {
    ESCAPE_CAPTURED.load(Ordering::Relaxed)
}
