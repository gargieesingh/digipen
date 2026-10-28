//! Creates and arranges DigiPen's windows.

use tauri::{AppHandle, Manager, Monitor, WebviewUrl, WebviewWindowBuilder};

use crate::platform;

/// Window label for the overlay on the monitor at `index` (as listed by the OS).
pub fn overlay_label(index: usize) -> String {
    format!("overlay-{index}")
}

/// Creates one transparent, click-through overlay covering each connected monitor.
pub fn create_overlays(app: &AppHandle) -> tauri::Result<()> {
    for (index, monitor) in app.available_monitors()?.iter().enumerate() {
        create_overlay(app, index, monitor)?;
    }
    Ok(())
}

/// Switches every overlay between pass-through (true) and capturing input (false).
pub fn set_overlays_click_through(app: &AppHandle, click_through: bool) -> tauri::Result<()> {
    for (label, window) in app.webview_windows() {
        if label.starts_with("overlay-") {
            platform::set_overlay_click_through(&window, click_through)?;
        }
    }
    Ok(())
}

fn create_overlay(app: &AppHandle, index: usize, monitor: &Monitor) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(
        app,
        overlay_label(index),
        WebviewUrl::App("overlay.html".into()),
    )
    .title("DigiPen Overlay")
    .transparent(true)
    .decorations(false)
    .shadow(false)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focusable(false)
    .focused(false)
    .visible(false)
    .build()?;

    // Position first, then size: moving onto a monitor with a different scale factor makes
    // Windows rescale the window, so the final physical size must be applied afterwards.
    // Full monitor bounds (not the work area) so the taskbar region can be annotated too.
    window.set_position(*monitor.position())?;
    window.set_size(*monitor.size())?;

    window.show()?;
    // Pass-through by default: clicks reach the apps underneath. Applied after `show()`
    // because showing the window resets its extended style.
    platform::set_overlay_click_through(&window, true)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overlay_labels_match_the_capability_pattern() {
        // capabilities/default.json grants permissions to windows labelled "overlay-*".
        assert_eq!(overlay_label(0), "overlay-0");
        assert_eq!(overlay_label(1), "overlay-1");
    }
}
