use std::sync::atomic::{AtomicIsize, Ordering};

use tauri::{Manager, WebviewWindow};
use windows::Win32::{
    Foundation::{HWND, RECT},
    Graphics::Gdi::{CombineRgn, CreateRectRgn, DeleteObject, SetWindowRgn, RGN_DIFF},
    UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsWindowVisible,
        SetForegroundWindow, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE, HWND_TOPMOST,
        SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, WS_CAPTION, WS_EX_APPWINDOW,
        WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_THICKFRAME,
    },
};

/// DigiPen owns the overlay's extended style instead of going through
/// `set_ignore_cursor_events`: the windowing library rebuilds the whole extended style from
/// its own flags on every change, which would drop WS_EX_TOOLWINDOW. Overlays are never
/// shown/hidden or restyled by the library after creation, so these bits stay as set here.
///
/// - WS_EX_NOACTIVATE: clicking never activates the overlay; the app underneath keeps focus.
/// - WS_EX_TOOLWINDOW (without WS_EX_APPWINDOW): hidden from the taskbar and Alt+Tab.
/// - WS_EX_TRANSPARENT | WS_EX_LAYERED: input passes through to the windows below.
pub fn set_overlay_click_through(window: &WebviewWindow, click_through: bool) -> tauri::Result<()> {
    // HWND is not Send; pass the raw handle value to the event-loop thread.
    let hwnd = window.hwnd()?.0 as isize;
    // Run on the event-loop thread so this is ordered after any pending window updates
    // (such as `show()`) that would otherwise overwrite the style.
    window.run_on_main_thread(move || {
        let hwnd = HWND(hwnd as *mut _);
        let pass_through = WS_EX_TRANSPARENT.0 as isize;
        // SAFETY: `hwnd` is a live window owned by this process; only style bits change.
        unsafe {
            let mut style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            style |= (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0 | WS_EX_LAYERED.0) as isize;
            style &= !(WS_EX_APPWINDOW.0 as isize);
            if click_through {
                style |= pass_through;
            } else {
                style &= !pass_through;
            }
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
            // Changing input mode must not restore a native caption or resize frame.
            let frame =
                GetWindowLongPtrW(hwnd, GWL_STYLE) & !((WS_CAPTION.0 | WS_THICKFRAME.0) as isize);
            SetWindowLongPtrW(hwnd, GWL_STYLE, frame);
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_NOMOVE
                    | SWP_NOSIZE
                    | SWP_NOACTIVATE
                    | SWP_FRAMECHANGED
                    | windows::Win32::UI::WindowsAndMessaging::SWP_NOZORDER,
            );
        }
    })
}

/// Showing a window through the windowing library resets its extended style, so the
/// toolbar's no-activate and tool-window bits are re-applied after every show. The toolbar
/// is then moved to the top of the always-on-top band so it sits above the overlays.
pub fn raise_toolbar_window(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    let overlays: Vec<isize> = window
        .app_handle()
        .webview_windows()
        .into_iter()
        .filter(|(label, _)| label.starts_with("overlay-"))
        .filter_map(|(_, overlay)| overlay.hwnd().ok().map(|h| h.0 as isize))
        .collect();
    window.run_on_main_thread(move || {
        let hwnd = HWND(hwnd as *mut _);
        // SAFETY: `hwnd` is a live window owned by this process; only style bits and
        // z-order change.
        unsafe {
            // Remove the toolbar rectangle from every drawing window. Z-order alone is
            // insufficient: WebView/window updates can put an overlay back above the bar.
            // Physical Win32 coordinates also cover monitors with different DPI scales.
            let mut toolbar_rect = RECT::default();
            let visible =
                IsWindowVisible(hwnd).as_bool() && GetWindowRect(hwnd, &mut toolbar_rect).is_ok();
            for overlay in overlays {
                let overlay = HWND(overlay as *mut _);
                if !visible {
                    let _ = SetWindowRgn(overlay, None, true);
                    continue;
                }
                let mut bounds = RECT::default();
                if GetWindowRect(overlay, &mut bounds).is_err() {
                    continue;
                }
                let region =
                    CreateRectRgn(0, 0, bounds.right - bounds.left, bounds.bottom - bounds.top);
                let hole = CreateRectRgn(
                    toolbar_rect.left - bounds.left,
                    toolbar_rect.top - bounds.top,
                    toolbar_rect.right - bounds.left,
                    toolbar_rect.bottom - bounds.top,
                );
                if region.0.is_null() || hole.0.is_null() {
                    let _ = DeleteObject(region.into());
                    let _ = DeleteObject(hole.into());
                    continue;
                }
                let combined = CombineRgn(Some(region), Some(region), Some(hole), RGN_DIFF);
                let _ = DeleteObject(hole.into());
                // Windows owns the region after a successful SetWindowRgn call.
                if combined.0 == 0 || SetWindowRgn(overlay, Some(region), true) == 0 {
                    let _ = DeleteObject(region.into());
                }
            }
            if !visible {
                return;
            }
            let mut style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            style |= (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize;
            style &= !((WS_EX_APPWINDOW.0 | WS_EX_TRANSPARENT.0) as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
            let _ = SetWindowPos(
                hwnd,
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
