use std::sync::atomic::{AtomicIsize, Ordering};

use tauri::WebviewWindow;
use windows::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM},
    UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::{
            GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsWindowVisible,
            SetForegroundWindow, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE,
            HTCLIENT, HTTRANSPARENT, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE,
            SWP_NOSIZE, SWP_NOZORDER, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCDESTROY, WM_NCHITTEST,
            WM_NCPAINT, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_CLIENTEDGE, WS_EX_DLGMODALFRAME,
            WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_STATICEDGE, WS_EX_TOOLWINDOW,
            WS_EX_TRANSPARENT, WS_EX_WINDOWEDGE, WS_POPUP, WS_THICKFRAME,
        },
    },
};

// Updated on the UI thread after toolbar show/resize/hide. Hit testing uses the same HWND.
static TOOLBAR: AtomicIsize = AtomicIsize::new(0);

/// Do not let Windows draw a caption or border on our transparent overlay. In addition,
/// make the toolbar's rectangle transparent to overlay hit testing. Unlike SetWindowRgn,
/// this does not change the compositor's window shape or trigger native frame painting.
unsafe extern "system" fn overlay_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    id: usize,
    _data: usize,
) -> LRESULT {
    match msg {
        WM_NCCALCSIZE | WM_NCPAINT => LRESULT(0),
        WM_NCACTIVATE => unsafe { DefSubclassProc(hwnd, msg, wparam, LPARAM(-1)) },
        WM_NCHITTEST => {
            let toolbar = HWND(TOOLBAR.load(Ordering::Relaxed) as *mut _);
            let x = (lparam.0 as u16 as i16) as i32;
            let y = ((lparam.0 >> 16) as u16 as i16) as i32;
            let mut rect = RECT::default();
            if !toolbar.0.is_null()
                && unsafe { IsWindowVisible(toolbar).as_bool() }
                && unsafe { GetWindowRect(toolbar, &mut rect).is_ok() }
                && x >= rect.left
                && x < rect.right
                && y >= rect.top
                && y < rect.bottom
            {
                LRESULT(HTTRANSPARENT as isize)
            } else {
                LRESULT(HTCLIENT as isize)
            }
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
    let hwnd = window.hwnd()?.0 as isize;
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
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_NOZORDER,
            );
        }
    })
}

/// Raise the toolbar without reshaping the transparent drawing windows.
pub fn raise_toolbar_window(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0 as isize;
    window.run_on_main_thread(move || {
        let handle = HWND(hwnd as *mut _);
        // SAFETY: this is a live window owned by the event-loop thread.
        unsafe {
            if !IsWindowVisible(handle).as_bool() {
                TOOLBAR.store(0, Ordering::Relaxed);
                return;
            }
            TOOLBAR.store(hwnd, Ordering::Relaxed);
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
