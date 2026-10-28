//! OS-specific window behaviour. Everything outside this module stays platform-neutral.

#[cfg(windows)]
mod windows;

use tauri::WebviewWindow;

/// Applies the overlay window behaviour and sets whether clicks pass through it.
///
/// Overlays never take keyboard focus from the app underneath and never appear in the
/// taskbar or Alt+Tab. When `click_through` is true, mouse and pen input goes to the
/// windows below; when false, the overlay receives it (draw mode).
///
/// Call this after the window has been shown, and use it for every click-through change.
pub fn set_overlay_click_through(window: &WebviewWindow, click_through: bool) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        windows::set_overlay_click_through(window, click_through)
    }
    #[cfg(not(windows))]
    {
        window.set_ignore_cursor_events(click_through)
    }
}
