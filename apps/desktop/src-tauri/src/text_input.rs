//! Keyboard focus for typing text on an overlay.
//!
//! Overlays normally never take focus, so the app underneath keeps receiving keys. While
//! text is typed, the overlay takes focus and DigiPen stops capturing Esc and Delete; when
//! the text is finished, focus goes back to the app that had it.

use tauri::WebviewWindow;

use crate::{input, platform};

#[tauri::command]
pub fn begin_text_input(window: WebviewWindow) -> Result<(), String> {
    input::set_text_editing(true);
    platform::begin_keyboard_focus(&window).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn end_text_input(window: WebviewWindow) -> Result<(), String> {
    input::set_text_editing(false);
    platform::end_keyboard_focus(&window).map_err(|err| err.to_string())
}
