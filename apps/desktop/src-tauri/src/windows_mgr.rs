//! Creates and arranges DigiPen's windows.

use std::{
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::Duration,
};

use serde::Deserialize;
use tauri::{
    AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

use crate::platform;

pub const TOOLBAR_LABEL: &str = "toolbar";

/// Maximum length and minimum thickness in logical pixels.
pub(crate) const TOOLBAR_WIDTH: f64 = 800.0;
const TOOLBAR_HEIGHT: f64 = 64.0;
const TOOLBAR_MAX_HEIGHT: f64 = 640.0;
/// Inset from the dock edge in logical pixels.
const DOCK_MARGIN: f64 = 8.0;
/// Matches the toolbar's CSS fade-out so the window hides after the fade finishes.
const TOOLBAR_FADE_OUT: Duration = Duration::from_millis(160);

#[derive(Clone, Copy)]
struct Dock {
    vertical: bool,
    minimized: bool,
    thickness: f64,
}

const DEFAULT_DOCK: Dock = Dock {
    vertical: false,
    minimized: false,
    thickness: TOOLBAR_HEIGHT,
};

/// Visible bar and popup in toolbar-local logical pixels, including a small shadow margin.
#[derive(Clone, Copy, Debug, Deserialize)]
pub struct ToolbarRect {
    pub left: f64,
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
}

struct ToolbarLayout {
    dock: Dock,
    viewport_width: f64,
    rects: Vec<ToolbarRect>,
}

static TOOLBAR_LAYOUT: Mutex<ToolbarLayout> = Mutex::new(ToolbarLayout {
    dock: DEFAULT_DOCK,
    viewport_width: TOOLBAR_WIDTH,
    rects: Vec::new(),
});

#[cfg(any(windows, target_os = "linux"))]
pub fn toolbar_layout() -> (f64, Vec<ToolbarRect>) {
    TOOLBAR_LAYOUT
        .lock()
        .map(|layout| (layout.viewport_width, layout.rects.clone()))
        .unwrap_or_else(|_| (TOOLBAR_WIDTH, Vec::new()))
}

/// Incremented on every toolbar show/hide so a delayed hide never hides a toolbar that
/// was shown again in the meantime.
static TOOLBAR_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Window label for the overlay on the monitor at `index` (as listed by the OS).
pub fn overlay_label(index: usize) -> String {
    format!("overlay-{index}")
}

/// Creates every DigiPen window: one overlay per monitor plus the hidden toolbar.
pub fn create_all(app: &AppHandle) -> tauri::Result<()> {
    sync_overlays(app)?;
    create_toolbar(app)
}

/// Destroys every DigiPen window. All ink is discarded and the WebViews' memory is freed;
/// only the tray icon remains.
pub fn destroy_all(app: &AppHandle) {
    TOOLBAR_GENERATION.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut layout) = TOOLBAR_LAYOUT.lock() {
        layout.dock = DEFAULT_DOCK;
        layout.viewport_width = TOOLBAR_WIDTH;
        layout.rects.clear();
    }
    for (label, window) in app.webview_windows() {
        if let Err(err) = window.destroy() {
            eprintln!("DigiPen: failed to close window {label}: {err}");
        }
    }
}

/// Re-read Extend mode before input capture. Reuse the WebViews (and their
/// history) when displays move or disconnect instead of destroying their ink.
fn sync_overlays(app: &AppHandle) -> tauri::Result<usize> {
    let monitors = app.available_monitors()?;
    for (index, monitor) in monitors.iter().enumerate() {
        let Some(window) = app.get_webview_window(&overlay_label(index)) else {
            create_overlay(app, index, monitor)?;
            continue;
        };
        let moved = window.outer_position()? != *monitor.position();
        if moved {
            window.set_position(*monitor.position())?;
        }
        if moved || window.inner_size()? != *monitor.size() {
            window.set_size(*monitor.size())?;
        }
        if !window.is_visible()? {
            window.show()?;
        }
    }
    Ok(monitors.len())
}

fn detached(label: &str, count: usize) -> bool {
    label
        .strip_prefix("overlay-")
        .and_then(|id| id.parse::<usize>().ok())
        .is_some_and(|index| index >= count)
}

/// Switches every overlay between pass-through (true) and capturing input (false).
pub fn set_overlays_click_through(app: &AppHandle, click_through: bool) -> tauri::Result<()> {
    let count = if click_through {
        usize::MAX
    } else {
        sync_overlays(app)?
    };
    let overlays = app.webview_windows();
    let targets = overlays.iter().filter(|(id, _)| id.starts_with("overlay-"));
    try_all(targets.map(|(label, window)| {
        if detached(label, count) {
            window.hide()?;
            return platform::set_overlay_click_through(window, true);
        }
        #[cfg(windows)]
        let result = platform::switch_input(window, click_through);
        #[cfg(not(windows))]
        let result = platform::set_overlay_click_through(window, click_through);
        if result.is_err() && click_through {
            // A hidden overlay cannot trap desktop input.
            if window.set_ignore_cursor_events(true).is_err() {
                let _ = window.hide();
            }
        }
        result
    }))
}

fn try_all<E>(results: impl Iterator<Item = Result<(), E>>) -> Result<(), E> {
    let mut first = Ok(());
    for result in results {
        if first.is_ok() {
            first = result;
        }
    }
    first
}

fn create_overlay(app: &AppHandle, index: usize, monitor: &Monitor) -> tauri::Result<()> {
    // X11 window managers and integration tests can identify the undecorated overlay.
    #[cfg(target_os = "linux")]
    let title = format!("DigiPen Overlay {index}");
    #[cfg(not(target_os = "linux"))]
    let title = "";
    let window = WebviewWindowBuilder::new(
        app,
        overlay_label(index),
        WebviewUrl::App("overlay.html".into()),
    )
    .title(title)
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

    // GTK needs its input region configured before the first map to avoid
    // briefly intercepting clicks. Windows retains its existing post-show ordering.
    #[cfg(target_os = "linux")]
    platform::set_overlay_click_through(&window, true)?;
    window.show()?;
    // Pass-through by default: clicks reach the apps underneath. Applied after `show()`
    // because showing the window resets its extended style.
    #[cfg(not(target_os = "linux"))]
    platform::set_overlay_click_through(&window, true)?;
    Ok(())
}

/// Creates the (hidden) toolbar window. It is shown only in draw mode.
fn create_toolbar(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, TOOLBAR_LABEL, WebviewUrl::App("toolbar.html".into()))
        .title("DigiPen Toolbar")
        .inner_size(TOOLBAR_WIDTH, TOOLBAR_HEIGHT)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        // GTK otherwise retains the previous minimum width after rotating the bar.
        .resizable(cfg!(target_os = "linux"))
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .visible(false)
        .build()?;
    Ok(())
}

/// Shows the toolbar on the selected edge of the monitor under the cursor.
pub fn show_toolbar(app: &AppHandle) -> tauri::Result<()> {
    TOOLBAR_GENERATION.fetch_add(1, Ordering::SeqCst);
    let Some(toolbar) = app.get_webview_window(TOOLBAR_LABEL) else {
        return Ok(());
    };
    if let Some(monitor) = active_monitor(app)? {
        place_toolbar(&toolbar, &monitor)?;
    }
    toolbar.show()?;
    platform::raise_toolbar_window(&toolbar)
}

/// Hides the toolbar once its fade-out animation has finished.
pub fn hide_toolbar(app: &AppHandle) {
    let generation = TOOLBAR_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(TOOLBAR_FADE_OUT);
        if TOOLBAR_GENERATION.load(Ordering::SeqCst) != generation {
            return; // Shown again (or hidden again) since; that call wins.
        }
        if let Some(toolbar) = app.get_webview_window(TOOLBAR_LABEL) {
            if let Err(err) = toolbar.hide() {
                eprintln!("DigiPen: failed to hide the toolbar: {err}");
            }
            if let Err(err) = platform::raise_toolbar_window(&toolbar) {
                eprintln!("DigiPen: failed to restore the drawing area: {err}");
            }
        }
    });
}

/// The monitor under the mouse/pen cursor, falling back to the primary monitor.
fn active_monitor(app: &AppHandle) -> tauri::Result<Option<Monitor>> {
    let cursor = app.cursor_position()?;
    match app.monitor_from_point(cursor.x, cursor.y)? {
        Some(monitor) => Ok(Some(monitor)),
        None => app.primary_monitor(),
    }
}

fn place_toolbar(toolbar: &WebviewWindow, monitor: &Monitor) -> tauri::Result<()> {
    let dock = TOOLBAR_LAYOUT
        .lock()
        .map(|layout| layout.dock)
        .unwrap_or(DEFAULT_DOCK);
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let (position, size) = dock.bounds(area.position, area.size, scale);
    // WebKitGTK may enforce a 200px minimum. Anchor the visible controls to
    // the outer edge of that surface. XShape passes unused space through.
    #[cfg(target_os = "linux")]
    let (position, size) = {
        let minimum = (200.0 * scale).round() as u32;
        let width = size.width.max(minimum);
        let height = size.height.max(minimum);
        let dx = (width - size.width) as i32;
        let dy = (height - size.height) as i32;
        let mut origin = position;
        if dock.vertical {
            origin.x -= dx;
            origin.y -= dy / 2;
        } else {
            origin.x -= dx / 2;
        }
        (origin, PhysicalSize::new(width, height))
    };
    // Move first so Windows applies the destination monitor's DPI before resizing.
    if toolbar.outer_position().ok() != Some(position) {
        toolbar.set_position(position)?;
    }
    if toolbar.inner_size().ok() != Some(size) {
        toolbar.set_size(size)?;
    }
    Ok(())
}

impl Dock {
    fn bounds(
        self,
        origin: PhysicalPosition<i32>,
        area: PhysicalSize<u32>,
        scale: f64,
    ) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
        let margin = (DOCK_MARGIN * scale).round() as u32;
        let length = if self.minimized {
            TOOLBAR_HEIGHT
        } else {
            TOOLBAR_WIDTH
        };
        let (width, height) = if self.vertical {
            (self.thickness, length)
        } else {
            (length, self.thickness)
        };
        let fit = |span: f64, available: u32| {
            ((span * scale).round() as u32).min(available.saturating_sub(2 * margin).max(1))
        };
        let size = PhysicalSize::new(fit(width, area.width), fit(height, area.height));
        let dx = area.width.saturating_sub(size.width);
        let dy = area.height.saturating_sub(size.height);
        let (x, y) = if self.vertical {
            (dx.saturating_sub(margin), dy / 2)
        } else {
            (dx / 2, margin.min(dy))
        };
        let position = PhysicalPosition::new(origin.x + x as i32, origin.y + y as i32);
        (position, size)
    }
}

/// Clamps a requested toolbar thickness to the allowed range.
fn clamp_thickness(height: f64) -> f64 {
    if height.is_finite() {
        height.clamp(TOOLBAR_HEIGHT, TOOLBAR_MAX_HEIGHT)
    } else {
        TOOLBAR_HEIGHT
    }
}

/// Keep the native window and protected hit areas in sync with the rendered controls.
#[tauri::command]
pub fn resize_toolbar(
    app: AppHandle,
    vertical: bool,
    minimized: bool,
    thickness: f64,
    viewport_width: f64,
    rects: Vec<ToolbarRect>,
) -> Result<(), String> {
    if let Ok(mut stored) = TOOLBAR_LAYOUT.lock() {
        stored.dock = Dock {
            vertical,
            minimized,
            thickness: clamp_thickness(thickness),
        };
        stored.viewport_width = valid_viewport_width(viewport_width);
        stored.rects = rects
            .into_iter()
            .take(2)
            .filter(|r| {
                [r.left, r.top, r.right, r.bottom]
                    .iter()
                    .all(|v| v.is_finite())
                    && r.right > r.left
                    && r.bottom > r.top
            })
            .collect();
    }
    let Some(toolbar) = app.get_webview_window(TOOLBAR_LABEL) else {
        return Ok(());
    };
    if let Some(monitor) = toolbar.current_monitor().map_err(|err| err.to_string())? {
        place_toolbar(&toolbar, &monitor).map_err(|err| err.to_string())?;
    }
    platform::raise_toolbar_window(&toolbar).map_err(|err| err.to_string())
}

fn valid_viewport_width(width: f64) -> f64 {
    if width.is_finite() && width > 0.0 {
        width
    } else {
        TOOLBAR_WIDTH
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extending_and_detaching_displays_keeps_only_live_targets() {
        assert!(!detached("overlay-0", 1));
        assert!(detached("overlay-1", 1));
        assert!(!detached("overlay-1", 2));
        assert!(detached("overlay-10", 2));
        assert!(!detached("toolbar", 1));
    }

    #[test]
    fn overlay_labels_match_the_capability_pattern() {
        // capabilities/default.json grants permissions to windows labelled "overlay-*".
        assert_eq!(overlay_label(0), "overlay-0");
        assert_eq!(overlay_label(1), "overlay-1");
    }

    #[test]
    fn toolbar_height_stays_in_range() {
        assert_eq!(clamp_thickness(10.0), TOOLBAR_HEIGHT);
        assert_eq!(clamp_thickness(200.0), 200.0);
        assert_eq!(clamp_thickness(5000.0), TOOLBAR_MAX_HEIGHT);
        assert_eq!(clamp_thickness(f64::NAN), TOOLBAR_HEIGHT);
    }

    #[test]
    fn toolbar_size_and_viewport_survive_mixed_dpi() {
        let origin = PhysicalPosition::new(1920, 0);
        let area = PhysicalSize::new(2880, 1620);
        let (pos, size) = DEFAULT_DOCK.bounds(origin, area, 1.5);
        assert_eq!(pos, PhysicalPosition::new(2760, 12));
        assert_eq!(size, PhysicalSize::new(1200, 96));
        assert_eq!(valid_viewport_width(640.0), 640.0);
        assert_eq!(valid_viewport_width(1000.0), 1000.0);
        assert_eq!(valid_viewport_width(0.0), TOOLBAR_WIDTH);
        assert_eq!(valid_viewport_width(f64::NAN), TOOLBAR_WIDTH);
    }

    #[test]
    fn dock_and_minimize_on_short_secondary_monitor() {
        let origin = PhysicalPosition::new(-1280, -720);
        let area = PhysicalSize::new(1280, 720);
        let mut dock = Dock {
            vertical: true,
            ..DEFAULT_DOCK
        };
        let (pos, size) = dock.bounds(origin, area, 1.0);
        assert_eq!(pos, PhysicalPosition::new(-72, -712));
        assert_eq!(size, PhysicalSize::new(64, 704));
        dock.thickness = 180.0;
        let (pos, size) = dock.bounds(origin, area, 1.0);
        assert_eq!(pos.x + size.width as i32, -8);
        dock.thickness = TOOLBAR_HEIGHT;
        dock.minimized = true;
        let (pos, size) = dock.bounds(origin, area, 1.0);
        assert_eq!(pos, PhysicalPosition::new(-72, -392));
        assert_eq!(size, PhysicalSize::new(64, 64));
        dock.vertical = false;
        let (pos, _) = dock.bounds(origin, area, 1.0);
        assert_eq!(pos, PhysicalPosition::new(-672, -712));
    }

    #[test]
    fn a_failed_overlay_does_not_skip_other_monitors() {
        let mut attempted = 0;
        let responses = [Ok(()), Err(2), Ok(()), Err(4)];
        let result = try_all(responses.into_iter().inspect(|_| attempted += 1));
        assert_eq!(attempted, 4);
        assert_eq!(result, Err(2));
    }
}
