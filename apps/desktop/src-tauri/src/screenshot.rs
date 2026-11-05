//! Copies a screenshot of the annotated screen to the clipboard.

use std::time::Duration;

use tauri::{AppHandle, Manager};

use crate::{platform, windows_mgr::TOOLBAR_LABEL};

/// Time for Windows to repaint the screen after the toolbar is hidden.
#[cfg_attr(not(windows), allow(dead_code))]
const REPAINT_DELAY: Duration = Duration::from_millis(150);

/// Captures the monitor under the cursor (desktop plus ink, without the toolbar) and puts
/// the image on the clipboard.
#[tauri::command]
pub async fn screenshot(app: AppHandle) -> Result<(), String> {
    let toolbar = app.get_webview_window(TOOLBAR_LABEL);
    let toolbar_visible = toolbar
        .as_ref()
        .and_then(|t| t.is_visible().ok())
        .unwrap_or(false);
    if let (Some(toolbar), true) = (&toolbar, toolbar_visible) {
        toolbar.hide().map_err(|e| e.to_string())?;
    }

    let cursor = app.cursor_position().map_err(|e| e.to_string())?;
    let result = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(REPAINT_DELAY);
        capture_to_clipboard(cursor.x.round() as i32, cursor.y.round() as i32)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);

    if let (Some(toolbar), true) = (&toolbar, toolbar_visible) {
        toolbar.show().map_err(|e| e.to_string())?;
        platform::raise_toolbar_window(toolbar).map_err(|e| e.to_string())?;
    }
    result
}

#[cfg(windows)]
fn capture_to_clipboard(x: i32, y: i32) -> Result<(), String> {
    use std::borrow::Cow;

    let monitor = xcap::Monitor::from_point(x, y).map_err(|e| e.to_string())?;
    let image = monitor.capture_image().map_err(|e| e.to_string())?;
    let (width, height) = (image.width() as usize, image.height() as usize);
    let mut clipboard = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    clipboard
        .set_image(arboard::ImageData {
            width,
            height,
            bytes: Cow::Owned(image.into_raw()),
        })
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn capture_to_clipboard(_x: i32, _y: i32) -> Result<(), String> {
    Err("Screenshots are not supported on this platform yet.".into())
}
