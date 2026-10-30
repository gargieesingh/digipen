//! OS-specific window behaviour. Everything outside this module stays platform-neutral.

#[cfg(windows)]
mod windows;

use tauri::WebviewWindow;

/// Makes an overlay behave like a pure annotation layer: it never takes keyboard focus
/// from the app underneath and never appears in the taskbar or Alt+Tab.
pub fn make_overlay_window(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    windows::set_no_activate_tool_window(window)?;
    #[cfg(not(windows))]
    let _ = window;
    Ok(())
}
