//! Detect the native display session before creating any input-capturing windows.

mod x11;
pub(crate) use x11::ensure_compositor;
pub(super) use x11::{
    begin_focus, end_focus, overlay_click_through, raise_toolbar, validate_display,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Session {
    X11,
    Wayland,
    Unsupported,
}

fn classify(
    session: Option<&str>,
    wayland_display: Option<&str>,
    wayland_socket: Option<&str>,
    display: Option<&str>,
) -> Session {
    let present = |value: Option<&str>| value.is_some_and(|v| !v.trim().is_empty());
    // DISPLAY can also be set by XWayland. Never use it alone if Wayland is indicated.
    if session == Some("wayland") || present(wayland_display) || present(wayland_socket) {
        return Session::Wayland;
    }
    if matches!(session, None | Some("") | Some("x11")) && present(display) {
        Session::X11
    } else {
        Session::Unsupported
    }
}

fn environment_session() -> Session {
    classify(
        std::env::var("XDG_SESSION_TYPE").ok().as_deref(),
        std::env::var("WAYLAND_DISPLAY").ok().as_deref(),
        std::env::var("WAYLAND_SOCKET").ok().as_deref(),
        std::env::var("DISPLAY").ok().as_deref(),
    )
}

pub(crate) fn session_name() -> &'static str {
    match environment_session() {
        Session::X11 => "x11",
        Session::Wayland => "wayland",
        Session::Unsupported => "unsupported",
    }
}

pub(super) fn check_session() -> Result<(), &'static str> {
    match environment_session() {
        Session::X11 => Ok(()),
        Session::Wayland => Err("Wayland is not supported by this X11 preview."),
        Session::Unsupported => Err("A native X11 graphical session is required."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn native_x11_requires_display() {
        assert_eq!(classify(Some("x11"), None, None, Some(":0")), Session::X11);
        assert_eq!(classify(None, None, None, Some(":99")), Session::X11);
        assert_eq!(
            classify(Some("x11"), None, None, None),
            Session::Unsupported
        );
        assert_eq!(classify(None, None, None, Some(" ")), Session::Unsupported);
    }

    #[test]
    fn rejects_xwayland_and_conflicting_environment() {
        assert_eq!(
            classify(Some("wayland"), None, None, Some(":0")),
            Session::Wayland
        );
        assert_eq!(
            classify(Some("x11"), Some("wayland-0"), None, Some(":0")),
            Session::Wayland
        );
        assert_eq!(
            classify(None, None, Some("3"), Some(":0")),
            Session::Wayland
        );
    }

    #[test]
    fn rejects_unknown_session_type() {
        assert_eq!(
            classify(Some("tty"), None, None, Some(":0")),
            Session::Unsupported
        );
    }
}
