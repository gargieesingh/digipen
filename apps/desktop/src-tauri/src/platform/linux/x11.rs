//! Native X11 safety checks and window focus. No Windows code is involved.

use std::{error::Error, sync::Mutex};

use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use tauri::WebviewWindow;
use x11rb::{
    connection::Connection,
    protocol::{
        shape::{ConnectionExt as _, SK, SO},
        xproto::{AtomEnum, ClipOrdering, ConnectionExt as _, InputFocus, Window},
    },
    rust_connection::RustConnection,
    CURRENT_TIME, NONE,
};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

static PREVIOUS_FOCUS: Mutex<Option<Window>> = Mutex::new(None);

/// Refuse to cover the desktop when there is no compositing manager. Without one,
/// a transparent top-level GTK window may otherwise obscure the entire desktop.
pub(crate) fn ensure_compositor(conn: &RustConnection, screen: usize) -> Result<()> {
    let name = format!("_NET_WM_CM_S{screen}");
    let atom = conn.intern_atom(false, name.as_bytes())?.reply()?.atom;
    if conn.get_selection_owner(atom)?.reply()?.owner == NONE {
        return Err("X11 compositing is unavailable; enable desktop compositing first".into());
    }
    Ok(())
}

pub(crate) fn validate_display() -> Result<()> {
    let (conn, screen) = x11rb::connect(None)?;
    let root = conn.setup().roots[screen].root;
    let shape = conn.shape_query_version()?.reply()?;
    if (shape.major_version, shape.minor_version) < (1, 1) {
        return Err("X11 SHAPE 1.1 is required for click-through windows".into());
    }
    ensure_compositor(&conn, screen)?;
    let wm = conn
        .intern_atom(false, b"_NET_SUPPORTING_WM_CHECK")?
        .reply()?
        .atom;
    let property = conn
        .get_property(false, root, wm, AtomEnum::WINDOW, 0, 1)?
        .reply()?;
    if property
        .value32()
        .and_then(|mut value| value.next())
        .is_none()
    {
        return Err("An EWMH-compatible X11 window manager is required".into());
    }
    Ok(())
}

/// Obtain the actual X11 client window rather than relying on an asynchronous GTK
/// ignore-cursor request. Never make an unsupported native window input-capturing.
fn window_id(window: &WebviewWindow) -> Result<Window> {
    match window.window_handle()?.as_raw() {
        RawWindowHandle::Xlib(handle) => Ok(u32::try_from(handle.window)?),
        RawWindowHandle::Xcb(handle) => Ok(handle.window.get()),
        _ => Err("Expected an X11 window handle".into()),
    }
}

fn change_input_shape(window: &WebviewWindow, click_through: bool) -> Result<()> {
    let xid = window_id(window)?;
    let (conn, _) = x11rb::connect(None)?;
    if click_through {
        // An empty input region leaves the visible ink untouched.
        conn.shape_rectangles(SO::SET, SK::INPUT, ClipOrdering::UNSORTED, xid, 0, 0, &[])?
            .check()?;
    } else {
        // None as source bitmap restores the window's default input region.
        conn.shape_mask(SO::SET, SK::INPUT, xid, 0, 0, NONE)?
            .check()?;
    }
    let region = conn.shape_get_rectangles(xid, SK::INPUT)?.reply()?;
    if region.rectangles.is_empty() != click_through {
        return Err("X11 overlay input region did not match requested mode".into());
    }
    Ok(())
}

pub(crate) fn overlay_click_through(
    window: &WebviewWindow,
    click_through: bool,
) -> tauri::Result<()> {
    change_input_shape(window, click_through)
        .map_err(|err| std::io::Error::other(err.to_string()).into())
}

/// Save keyboard focus before temporarily enabling text editing.
pub(crate) fn begin_focus(window: &WebviewWindow) -> tauri::Result<()> {
    if let Ok((conn, _)) = x11rb::connect(None) {
        if let Ok(cookie) = conn.get_input_focus() {
            if let Ok(reply) = cookie.reply() {
                if let Ok(mut focus) = PREVIOUS_FOCUS.lock() {
                    if focus.is_none() && reply.focus > 1 {
                        *focus = Some(reply.focus);
                    }
                }
            }
        }
    }
    window.set_focusable(true)?;
    window.set_focus()
}

/// Reset focusability, then return focus to the app that was active before editing.
/// That window may have been closed while the user was typing.
pub(crate) fn end_focus(window: &WebviewWindow) -> tauri::Result<()> {
    window.set_focusable(false)?;
    let previous = PREVIOUS_FOCUS
        .lock()
        .ok()
        .and_then(|mut focus| focus.take());
    if let (Some(previous), Ok((conn, _))) = (previous, x11rb::connect(None)) {
        if let Ok(cookie) = conn.set_input_focus(InputFocus::PARENT, previous, CURRENT_TIME) {
            let _ = cookie.check();
        }
    }
    Ok(())
}
