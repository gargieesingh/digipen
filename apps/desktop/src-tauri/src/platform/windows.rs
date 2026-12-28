use std::sync::{
    atomic::{AtomicIsize, Ordering},
    Mutex,
};

use tauri::{Emitter, EventTarget, Manager, WebviewWindow};
use windows::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM},
    Graphics::Gdi::{CombineRgn, CreateRectRgn, DeleteObject, SetWindowRgn, RGN_DIFF, RGN_OR},
    UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::{
            GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsWindowVisible,
            SetForegroundWindow, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE, HTCLIENT,
            HTTRANSPARENT, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
            SWP_NOZORDER, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCDESTROY, WM_NCHITTEST, WM_NCPAINT,
            WS_CAPTION, WS_EX_APPWINDOW, WS_EX_CLIENTEDGE, WS_EX_DLGMODALFRAME, WS_EX_LAYERED,
            WS_EX_NOACTIVATE, WS_EX_STATICEDGE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
            WS_EX_WINDOWEDGE, WS_POPUP, WS_THICKFRAME,
        },
    },
};

type PixelRect = [i32; 4];

// Screen-space protected rectangles, updated only on the UI thread.
static TOOLBAR_RECTS: Mutex<Vec<PixelRect>> = Mutex::new(Vec::new());

/// Keep both windows frameless even when their native regions are changed. Overlay
/// hit testing also rejects the protected areas as a fallback if region clipping fails.
unsafe extern "system" fn overlay_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    id: usize,
    toolbar_window: usize,
) -> LRESULT {
    match msg {
        WM_NCCALCSIZE | WM_NCPAINT => LRESULT(0),
        WM_NCACTIVATE => unsafe { DefSubclassProc(hwnd, msg, wparam, LPARAM(-1)) },
        WM_NCHITTEST => {
            let x = (lparam.0 as u16 as i16) as i32;
            let y = ((lparam.0 >> 16) as u16 as i16) as i32;
            let blocked = toolbar_window == 0
                && TOOLBAR_RECTS.try_lock().is_ok_and(|rects| {
                    rects
                        .iter()
                        .any(|r| x >= r[0] && x < r[2] && y >= r[1] && y < r[3])
                });
            LRESULT(if blocked {
                HTTRANSPARENT as isize
            } else {
                HTCLIENT as isize
            })
        }
        WM_NCDESTROY => unsafe {
            let _ = RemoveWindowSubclass(hwnd, Some(overlay_proc), id);
            DefSubclassProc(hwnd, msg, wparam, lparam)
        },
        _ => unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) },
    }
}

/// Make an overlay fully borderless and keep underlying apps focused. The layered and
/// transparent bits are used together only in pass-through, as required for native
/// click-through. Draw mode restores normal WebView hit testing.
pub fn set_overlay_click_through(window: &WebviewWindow, click_through: bool) -> tauri::Result<()> {
    schedule_input_change(window, click_through, None)
}

/// Only the mode worker waits. Startup can run on the UI thread itself.
pub(crate) fn switch_input(window: &WebviewWindow, pass: bool) -> tauri::Result<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    schedule_input_change(window, pass, Some(tx))?;
    match rx.recv_timeout(std::time::Duration::from_secs(2)) {
        Ok(true) => Ok(()),
        _ => Err(std::io::Error::other("overlay input change was not confirmed").into()),
    }
}

fn schedule_input_change(
    window: &WebviewWindow,
    click_through: bool,
    result: Option<std::sync::mpsc::Sender<bool>>,
) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    let fallback = window.clone();
    window.run_on_main_thread(move || {
        let hwnd = HWND(hwnd as *mut _);
        // SAFETY: all HWND operations and subclass installation happen on the owner thread.
        unsafe {
            if !SetWindowSubclass(hwnd, Some(overlay_proc), 1, 0).as_bool() {
                eprintln!("DigiPen: failed to install borderless overlay handler");
            }
            let mut style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            style |= (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize;
            style &= !((WS_EX_APPWINDOW.0
                | WS_EX_CLIENTEDGE.0
                | WS_EX_DLGMODALFRAME.0
                | WS_EX_STATICEDGE.0
                | WS_EX_WINDOWEDGE.0) as isize);
            let pass = (WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0) as isize;
            if click_through {
                style |= pass;
            } else {
                style &= !pass;
            }
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
            let frame = (GetWindowLongPtrW(hwnd, GWL_STYLE)
                & !((WS_CAPTION.0 | WS_THICKFRAME.0) as isize))
                | WS_POPUP.0 as isize;
            SetWindowLongPtrW(hwnd, GWL_STYLE, frame);
            let positioned = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_NOZORDER,
            );
            // Read back the effective bits. A zero previous style alone is ambiguous.
            let actual = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let verified = positioned.is_ok() && actual & pass == style & pass;
            if !verified {
                eprintln!("DigiPen: unconfirmed overlay input style, releasing input");
                if fallback.set_ignore_cursor_events(true).is_err() {
                    let _ = fallback.hide();
                }
            }
            if let Some(reply) = result {
                let _ = reply.send(verified);
            }
        }
    })
}

/// Set a native shape containing (or excluding) the supplied client rectangles. Region
/// ownership transfers to Windows only on success.
fn set_region(hwnd: HWND, bounds: &RECT, rects: &[PixelRect], exclude: bool) {
    // SAFETY: this is called on the window owner thread. Every GDI handle is released
    // unless ownership is transferred to the OS by SetWindowRgn.
    unsafe {
        if exclude && rects.is_empty() {
            let _ = SetWindowRgn(hwnd, None, true);
            return;
        }
        let region = if exclude {
            CreateRectRgn(0, 0, bounds.right - bounds.left, bounds.bottom - bounds.top)
        } else {
            CreateRectRgn(0, 0, 0, 0)
        };
        if region.0.is_null() {
            return;
        }
        let operation = if exclude { RGN_DIFF } else { RGN_OR };
        for r in rects {
            let piece = CreateRectRgn(r[0], r[1], r[2], r[3]);
            if piece.0.is_null() {
                let _ = DeleteObject(region.into());
                return;
            }
            let combined = CombineRgn(Some(region), Some(region), Some(piece), operation);
            let _ = DeleteObject(piece.into());
            if combined.0 == 0 {
                let _ = DeleteObject(region.into());
                return;
            }
        }
        if SetWindowRgn(hwnd, Some(region), true) == 0 {
            let _ = DeleteObject(region.into());
        }
    }
}

/// Translate the actual WebView viewport into physical window pixels.
/// Do not assume the CSS viewport retained its original width after recreation.
fn toolbar_regions(bounds: &RECT) -> Vec<PixelRect> {
    let (viewport_width, layout) = crate::windows_mgr::toolbar_layout();
    toolbar_regions_for_layout(bounds, viewport_width, &layout)
}

fn toolbar_regions_for_layout(
    bounds: &RECT,
    viewport_width: f64,
    layout: &[crate::windows_mgr::ToolbarRect],
) -> Vec<PixelRect> {
    let width = bounds.right - bounds.left;
    let height = bounds.bottom - bounds.top;
    let scale = f64::from(width) / viewport_width;
    layout
        .iter()
        .map(|r| {
            [
                ((r.left * scale).floor() as i32).clamp(0, width),
                ((r.top * scale).floor() as i32).clamp(0, height),
                ((r.right * scale).ceil() as i32).clamp(0, width),
                ((r.bottom * scale).ceil() as i32).clamp(0, height),
            ]
        })
        .filter(|r| r[0] < r[2] && r[1] < r[3])
        .collect()
}

/// Exclude toolbar/popup areas from the overlay at the native HWND level, not just mouse
/// hit testing: a pen's pointer messages can otherwise still hit the WebView under it.
/// Preserve all ink and release the excluded area again when the toolbar hides.
pub fn raise_toolbar_window(window: &WebviewWindow, dragging: bool) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    let app = window.app_handle().clone();
    let overlays: Vec<_> = app
        .webview_windows()
        .into_iter()
        .filter(|(label, _)| label.starts_with("overlay-"))
        .filter_map(|(label, w)| w.hwnd().ok().map(|h| (label, h.0 as isize)))
        .collect();
    window.run_on_main_thread(move || {
        let handle = HWND(hwnd as *mut _);
        // SAFETY: these windows belong to the event-loop thread.
        unsafe {
            let mut toolbar_bounds = RECT::default();
            let visible = IsWindowVisible(handle).as_bool()
                && GetWindowRect(handle, &mut toolbar_bounds).is_ok()
                && toolbar_bounds.right > toolbar_bounds.left
                && toolbar_bounds.bottom > toolbar_bounds.top;
            let screen_rects = if visible && dragging {
                // SetWindowRgn clips painting as well as input. During pointer
                // capture, let the WebView paint freely and release the old
                // holes in the ink overlays. Restore tight regions on drop.
                set_region(handle, &toolbar_bounds, &[], true);
                Vec::new()
            } else if visible {
                let rects = toolbar_regions(&toolbar_bounds);
                // Protect the toolbar's own frame while changing its native region, too.
                let _ = SetWindowSubclass(handle, Some(overlay_proc), 1, 1);
                let frame = (GetWindowLongPtrW(handle, GWL_STYLE)
                    & !((WS_CAPTION.0 | WS_THICKFRAME.0) as isize))
                    | WS_POPUP.0 as isize;
                SetWindowLongPtrW(handle, GWL_STYLE, frame);
                set_region(handle, &toolbar_bounds, &rects, false);
                rects
                    .into_iter()
                    .map(|r| {
                        [
                            r[0] + toolbar_bounds.left,
                            r[1] + toolbar_bounds.top,
                            r[2] + toolbar_bounds.left,
                            r[3] + toolbar_bounds.top,
                        ]
                    })
                    .collect::<Vec<_>>()
            } else {
                Vec::new()
            };
            if let Ok(mut stored) = TOOLBAR_RECTS.lock() {
                stored.clone_from(&screen_rects);
            }
            for (label, raw) in overlays {
                let overlay = HWND(raw as *mut _);
                let mut bounds = RECT::default();
                if GetWindowRect(overlay, &mut bounds).is_err() {
                    continue;
                }
                // A captured stroke may leave this HWND. Protect the toolbar
                // on the destination too, in the origin overlay's coordinates.
                let rects: Vec<_> = screen_rects
                    .iter()
                    .map(|r| {
                        [
                            r[0] - bounds.left,
                            r[1] - bounds.top,
                            r[2] - bounds.left,
                            r[3] - bounds.top,
                        ]
                    })
                    .collect();
                let local: Vec<_> = rects
                    .iter()
                    .copied()
                    .filter(|r| {
                        r[0] < bounds.right - bounds.left
                            && r[2] > 0
                            && r[1] < bounds.bottom - bounds.top
                            && r[3] > 0
                    })
                    .collect();
                set_region(overlay, &bounds, &local, true);
                // Pointer capture can deliver one last batch after crossing a native hole.
                // The editor rejects those samples using the same physical rectangles.
                let _ = app.emit_to(
                    EventTarget::webview_window(label),
                    "toolbar-protection",
                    rects,
                );
            }
            if !visible || dragging {
                return;
            }
            let mut style = GetWindowLongPtrW(handle, GWL_EXSTYLE);
            style |= (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize;
            style &= !((WS_EX_APPWINDOW.0 | WS_EX_TRANSPARENT.0) as isize);
            SetWindowLongPtrW(handle, GWL_EXSTYLE, style);
            let _ = SetWindowPos(
                handle,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    })
}

/// The window that had focus before an overlay took it for typing.
static PREVIOUS_FOREGROUND: AtomicIsize = AtomicIsize::new(0);

pub fn begin_keyboard_focus(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    let target = window.clone();
    window.run_on_main_thread(move || {
        let handle = HWND(hwnd as *mut _);
        // SAFETY: `handle` is a live window owned by this process; only one style bit changes.
        unsafe {
            let previous = GetForegroundWindow();
            if previous.0 as isize != hwnd {
                PREVIOUS_FOREGROUND.store(previous.0 as isize, Ordering::SeqCst);
            }
            let style = GetWindowLongPtrW(handle, GWL_EXSTYLE) & !(WS_EX_NOACTIVATE.0 as isize);
            SetWindowLongPtrW(handle, GWL_EXSTYLE, style);
        }
        if let Err(err) = target.set_focus() {
            eprintln!("DigiPen: failed to focus the overlay for typing: {err}");
        }
    })
}

pub fn end_keyboard_focus(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    window.run_on_main_thread(move || {
        let handle = HWND(hwnd as *mut _);
        // SAFETY: `handle` is a live window owned by this process; the previous foreground
        // window is only activated if it still exists (SetForegroundWindow fails otherwise).
        unsafe {
            let style = GetWindowLongPtrW(handle, GWL_EXSTYLE) | WS_EX_NOACTIVATE.0 as isize;
            SetWindowLongPtrW(handle, GWL_EXSTYLE, style);
            let previous = PREVIOUS_FOREGROUND.swap(0, Ordering::SeqCst);
            if previous != 0 && GetForegroundWindow().0 as isize == hwnd {
                let _ = SetForegroundWindow(HWND(previous as *mut _));
            }
        }
    })
}

#[cfg(test)]
mod toolbar_region_tests {
    use super::*;
    use crate::windows_mgr::ToolbarRect;

    #[test]
    fn preserves_rightmost_controls_when_webview_width_changes() {
        // A reopened WebView can report a viewport other than the requested 800 CSS px.
        // The full right edge must be mapped into the native region at the true ratio.
        let bounds = RECT {
            left: 20,
            top: 10,
            right: 1020,
            bottom: 90,
        };
        let bar = ToolbarRect {
            left: 8.0,
            top: 8.0,
            right: 632.0,
            bottom: 48.0,
        };
        assert_eq!(
            toolbar_regions_for_layout(&bounds, 640.0, &[bar]),
            vec![[12, 12, 988, 75]]
        );
        assert!(toolbar_regions_for_layout(&bounds, 640.0, &[]).is_empty());
    }
}
