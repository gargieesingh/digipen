use tauri::WebviewWindow;
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW,
};

/// WS_EX_NOACTIVATE: clicking the window never activates it, so the app underneath keeps focus.
/// WS_EX_TOOLWINDOW (without WS_EX_APPWINDOW): hidden from the taskbar and Alt+Tab.
pub fn set_no_activate_tool_window(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?;
    // SAFETY: `hwnd` is a live window owned by this process; we only flip extended style bits.
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let style = (style | (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize)
            & !(WS_EX_APPWINDOW.0 as isize);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
    }
    Ok(())
}
