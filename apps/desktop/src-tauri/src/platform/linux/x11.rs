//! Native X11 safety checks and window focus. No Windows code is involved.

use std::{error::Error, sync::Mutex};

use tauri::WebviewWindow;
use x11rb::{
    connection::Connection,
    protocol::{
        shape::ConnectionExt as _,
        xproto::{AtomEnum, ConnectionExt as _, InputFocus, Window},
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
