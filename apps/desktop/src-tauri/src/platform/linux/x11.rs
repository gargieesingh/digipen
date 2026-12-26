//! Native X11 safety checks and window focus. No Windows code is involved.

use std::{
    error::Error,
    sync::{mpsc, Mutex},
    time::Duration,
};

use gtk::{glib::object::ObjectType, prelude::*};
use tauri::WebviewWindow;
use x11rb::{
    connection::Connection,
    protocol::{
        shape::{ConnectionExt as _, SK, SO},
        xproto::{
            AtomEnum, ClipOrdering, ConfigureWindowAux, ConnectionExt as _, InputFocus, Rectangle,
            StackMode, Window,
        },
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

/// GTK windows must be realised and manipulated on their own UI thread. The
/// mode controller runs on a background thread; startup already runs on GTK's.
fn on_gtk_thread(
    window: &WebviewWindow,
    action: impl FnOnce(&WebviewWindow) -> Result<()> + Send + 'static,
) -> tauri::Result<()> {
    if gtk::is_initialized_main_thread() {
        return action(window).map_err(|err| std::io::Error::other(err.to_string()).into());
    }
    let (sender, receiver) = mpsc::sync_channel(1);
    let window_on_thread = window.clone();
    window.run_on_main_thread(move || {
        let result = action(&window_on_thread).map_err(|err| err.to_string());
        let _ = sender.send(result);
    })?;
    receiver
        .recv_timeout(Duration::from_secs(5))
        .map_err(|err| std::io::Error::other(err.to_string()))?
        .map_err(|err| std::io::Error::other(err).into())
}

/// Use the realised GDK X11 window, even while the Tauri WebView is hidden.
fn window_id(gtk_window: &gtk::ApplicationWindow) -> Result<Window> {
    if !gtk_window.is_realized() {
        gtk_window.realize();
    }
    let native = gtk_window.window().ok_or("GTK window not realised")?;
    let is_x11 =
        gtk::glib::Type::from_name("GdkX11Window").is_some_and(|kind| native.type_().is_a(kind));
    if !is_x11 {
        return Err("Expected a native GDK X11 window".into());
    }
    // SAFETY: this is a live GdkX11Window on GTK's owning thread. GDK owns
    // the handle and the local GTK reference remains alive during the call.
    let xid = unsafe { gdk_x11_sys::gdk_x11_window_get_xid(native.as_ptr().cast()) };
    Ok(u32::try_from(xid)?)
}

/// A reparenting X11 window manager may intercept clicks on its frame even
/// when the application window itself has an empty input region.
fn top_level_frame(conn: &RustConnection, window: Window) -> Result<Window> {
    let mut current = window;
    for _ in 0..16 {
        let tree = conn.query_tree(current)?.reply()?;
        if tree.parent == tree.root {
            return Ok(current);
        }
        if tree.parent == NONE || tree.parent == current {
            break;
        }
        current = tree.parent;
    }
    Err("Unable to identify the X11 window frame".into())
}

/// Modify only a frame exclusively associated with this DigiPen client.
/// Refuse shared containers instead of affecting another application's input.
fn own_frame(conn: &RustConnection, xid: Window) -> Result<Option<Window>> {
    let frame = top_level_frame(conn, xid)?;
    if frame == xid {
        return Ok(None);
    }
    let root = conn.query_tree(xid)?.reply()?.root;
    let clients = conn.intern_atom(false, b"_NET_CLIENT_LIST")?.reply()?.atom;
    let property = conn
        .get_property(false, root, clients, AtomEnum::WINDOW, 0, u32::MAX)?
        .reply()?;
    let windows = property.value32().ok_or("Missing X11 client list")?;
    for client in windows {
        if client != xid && top_level_frame(conn, client)? == frame {
            return Err("DigiPen cannot safely shape a shared X11 frame".into());
        }
    }
    Ok(Some(frame))
}

fn apply_overlay_shape(gtk_window: &gtk::ApplicationWindow, click_through: bool) -> Result<()> {
    let xid = window_id(gtk_window)?;
    // Store the region with GTK before it maps or resizes the window.
    let empty = gtk::cairo::Region::create();
    gtk_window.input_shape_combine_region(click_through.then_some(&empty));
    gtk_window.display().sync();
    let (conn, _) = x11rb::connect(None)?;
    let frame = own_frame(&conn, xid)?;
    for target in std::iter::once(xid).chain(frame) {
        if click_through {
            conn.shape_rectangles(
                SO::SET,
                SK::INPUT,
                ClipOrdering::UNSORTED,
                target,
                0,
                0,
                &[],
            )?
            .check()?;
        } else {
            conn.shape_mask(SO::SET, SK::INPUT, target, 0, 0, NONE)?
                .check()?;
        }
        let region = conn.shape_get_rectangles(target, SK::INPUT)?.reply()?;
        if region.rectangles.is_empty() != click_through {
            return Err("X11 overlay input region did not match requested mode".into());
        }
    }
    Ok(())
}

fn change_input_shape(window: &WebviewWindow, click_through: bool) -> Result<()> {
    let gtk_window = window.gtk_window()?;
    if !gtk_window.is_visible() {
        // At initial realization there is no WM frame yet. Reapply the
        // pass-through region when the native window is actually mapped.
        gtk_window.connect_map_event(|gtk_window, _| {
            if let Err(err) = apply_overlay_shape(gtk_window, true) {
                eprintln!("DigiPen: X11 overlay map safety check failed: {err}");
                std::process::exit(1);
            }
            gtk::glib::Propagation::Proceed
        });
    }
    apply_overlay_shape(&gtk_window, click_through)
}

pub(crate) fn overlay_click_through(
    window: &WebviewWindow,
    click_through: bool,
) -> tauri::Result<()> {
    on_gtk_thread(window, move |window| {
        change_input_shape(window, click_through)
    })
}

/// Convert frontend hit rectangles from CSS coordinates to X11 physical pixels.
/// X11 accepts signed origins and unsigned sizes; guard the conversion at the bounds.
fn toolbar_rectangles(
    viewport: f64,
    width: u16,
    rects: &[crate::windows_mgr::ToolbarRect],
) -> Vec<Rectangle> {
    if !viewport.is_finite() || viewport <= 0.0 || width == 0 {
        return Vec::new();
    }
    let scale = f64::from(width) / viewport;
    let max_x = f64::from(width.min(i16::MAX as u16));
    let max_y = f64::from(i16::MAX);
    rects
        .iter()
        .filter_map(|rect| {
            if ![rect.left, rect.top, rect.right, rect.bottom]
                .iter()
                .all(|value| value.is_finite())
            {
                return None;
            }
            let left = (rect.left * scale).floor().clamp(0.0, max_x) as i16;
            let right = (rect.right * scale).ceil().clamp(0.0, max_x) as i16;
            let top = (rect.top * scale).floor().clamp(0.0, max_y) as i16;
            let bottom = (rect.bottom * scale).ceil().clamp(0.0, max_y) as i16;
            (right > left && bottom > top).then(|| Rectangle {
                x: left,
                y: top,
                width: (right - left) as u16,
                height: (bottom - top) as u16,
            })
        })
        .collect()
}

fn update_toolbar_region(window: &WebviewWindow) -> Result<()> {
    let gtk_window = window.gtk_window()?;
    if !gtk_window.is_visible() {
        return Ok(());
    }
    let xid = window_id(&gtk_window)?;
    gtk_window.display().sync();
    let (conn, _) = x11rb::connect(None)?;
    let geometry = conn.get_geometry(xid)?.reply()?;
    let (viewport, rects) = crate::windows_mgr::toolbar_layout();
    let rectangles = toolbar_rectangles(viewport, geometry.width, &rects);
    // The WebView can report its layout after the window is first shown. Until
    // then allow the whole toolbar to receive clicks instead of blocking its controls.
    if !rectangles.is_empty() {
        conn.shape_rectangles(
            SO::SET,
            SK::INPUT,
            ClipOrdering::UNSORTED,
            xid,
            0,
            0,
            &rectangles,
        )?
        .check()?;
    }
    // Raise without explicitly taking keyboard focus from the underlying app.
    conn.configure_window(xid, &ConfigureWindowAux::new().stack_mode(StackMode::ABOVE))?
        .check()?;
    Ok(())
}

pub(crate) fn raise_toolbar(window: &WebviewWindow) -> tauri::Result<()> {
    window.set_always_on_top(true)?;
    on_gtk_thread(window, update_toolbar_region)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::windows_mgr::ToolbarRect;

    #[test]
    fn toolbar_region_scales_and_clips_to_physical_window_width() {
        let rect = ToolbarRect {
            left: -4.0,
            top: 8.0,
            right: 900.0,
            bottom: 52.0,
        };
        let regions = toolbar_rectangles(800.0, 1200, &[rect]);
        assert_eq!(regions.len(), 1);
        let actual = regions[0];
        assert_eq!(actual.x, 0);
        assert_eq!(actual.y, 12);
        assert_eq!(actual.width, 1200);
        assert_eq!(actual.height, 66);
        assert!(toolbar_rectangles(0.0, 1200, &[rect]).is_empty());
    }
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
