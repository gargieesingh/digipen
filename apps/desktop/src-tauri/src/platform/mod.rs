//! OS-specific window behaviour. Everything outside this module stays platform-neutral.

#[cfg(target_os = "linux")]
mod linux;
#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub(crate) use windows::switch_input;

#[cfg(target_os = "linux")]
pub fn check_session() -> Result<(), String> {
    linux::check_session().map_err(str::to_owned)?;
    linux::validate_display().map_err(|err| err.to_string())
}

#[cfg(target_os = "linux")]
pub(crate) use linux::{ensure_compositor, session_name as linux_session_name};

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
    #[cfg(target_os = "linux")]
    {
        linux::overlay_click_through(window, click_through)
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        window.set_ignore_cursor_events(click_through)
    }
}

/// Applies the toolbar window behaviour: never takes focus from the app underneath, hidden
/// from the taskbar and Alt+Tab, and raised above the overlays.
///
/// Call this every time after the toolbar is shown.
pub fn raise_toolbar_window(window: &WebviewWindow) -> tauri::Result<()> {
    update_toolbar_window(window, false)
}

pub fn update_toolbar_window(window: &WebviewWindow, dragging: bool) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        windows::raise_toolbar_window(window, dragging)
    }
    #[cfg(not(windows))]
    if dragging {
        // X11 input shapes do not clip painting. Refresh only on release.
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        linux::raise_toolbar(window)
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        window.set_always_on_top(true)
    }
}

/// Lets an overlay take keyboard focus so text can be typed into it.
pub fn begin_keyboard_focus(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        windows::begin_keyboard_focus(window)
    }
    #[cfg(target_os = "linux")]
    {
        linux::begin_focus(window)
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        window.set_focus()
    }
}

/// Makes the overlay non-focusable again and gives focus back to the app that had it.
pub fn end_keyboard_focus(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        windows::end_keyboard_focus(window)
    }
    #[cfg(target_os = "linux")]
    {
        linux::end_focus(window)
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = window;
        Ok(())
    }
}
