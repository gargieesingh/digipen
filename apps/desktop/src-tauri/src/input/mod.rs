//! Global input monitoring. Turns system-wide keyboard and pointer input into mode intents.
//!
//! The hooks only watch for DigiPen's own shortcuts and for which device (pen or mouse) is
//! in use; they never record or store input.

mod keys;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(all(test, not(target_os = "linux")))]
#[path = "linux/devices.rs"]
mod linux_devices;
mod pointer;
#[cfg(windows)]
mod raw_input;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "linux")]
pub(crate) use linux::{
    device_availability as linux_device_availability,
    shortcuts_registered as linux_shortcuts_registered,
};

use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::Sender,
};

use crate::mode::Intent;

/// Whether DigiPen's shortcuts are active. False while DigiPen is closed to the tray.
static HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(true);
/// Alt is currently being used to draw; its release must not open the app's menu bar.
static ALT_DRAWING: AtomicBool = AtomicBool::new(false);
/// Text is being typed into an overlay: Esc and Delete must reach the text box.
static TEXT_EDITING: AtomicBool = AtomicBool::new(false);
/// Whether any overlay has a selection (Delete/Backspace delete it in draw mode).
static SELECTION_ACTIVE: AtomicBool = AtomicBool::new(false);
/// Whether Esc is currently DigiPen's (true in draw mode). When false, Esc reaches apps.
static ESCAPE_CAPTURED: AtomicBool = AtomicBool::new(false);

/// Starts the global input hooks on their own thread. Intents are sent to `intents`.
pub fn start(intents: Sender<Intent>) {
    #[cfg(windows)]
    windows::start(intents);
    #[cfg(target_os = "linux")]
    linux::start(intents);
    #[cfg(not(any(windows, target_os = "linux")))]
    drop(intents);
}

/// Records a pen event confirmed by a WebView.
pub fn note_pen() {
    #[cfg(windows)]
    windows::note_pen();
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

/// Marks that the current Alt press is being used to draw.
pub fn suppress_alt_menu() {
    ALT_DRAWING.store(true, Ordering::Relaxed);
}

/// True once per Alt draw gesture: the caller must suppress the menu bar on Alt release.
#[cfg_attr(not(windows), allow(dead_code))]
fn take_alt_drawing() -> bool {
    ALT_DRAWING.swap(false, Ordering::Relaxed)
}

/// Sets whether Esc is consumed by DigiPen (draw mode) or passed on to apps.
pub fn set_escape_captured(captured: bool) {
    ESCAPE_CAPTURED.store(captured, Ordering::Relaxed);
}

pub fn set_text_editing(editing: bool) {
    TEXT_EDITING.store(editing, Ordering::Relaxed);
}

pub fn set_selection_active(active: bool) {
    SELECTION_ACTIVE.store(active, Ordering::Relaxed);
}

/// Keys DigiPen takes right now: Esc in draw mode, Delete/Backspace when there is also a
/// selection. Nothing is taken while text is being typed.
#[cfg_attr(not(windows), allow(dead_code))]
fn captures() -> keys::Captures {
    let escape = ESCAPE_CAPTURED.load(Ordering::Relaxed) && !TEXT_EDITING.load(Ordering::Relaxed);
    keys::Captures {
        escape,
        delete: escape && SELECTION_ACTIVE.load(Ordering::Relaxed),
    }
}
