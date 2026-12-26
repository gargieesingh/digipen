//! Opt-in local Linux compatibility diagnostics. Never sends information remotely.

use std::sync::Mutex;

use arboard::Clipboard;
use serde_json::json;
use x11rb::protocol::{shape::ConnectionExt as _, xinput::ConnectionExt as _};

static CLIPBOARD: Mutex<Option<Clipboard>> = Mutex::new(None);

fn safe_value(value: &str) -> &str {
    if !value.is_empty()
        && value.len() <= 32
        && value
            .bytes()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, b'.' | b'_' | b'-'))
    {
        value
    } else {
        "unknown"
    }
}

fn release_field<'a>(release: &'a str, key: &str) -> &'a str {
    release
        .lines()
        .filter_map(|line| line.split_once('='))
        .find(|(name, _)| *name == key)
        .map(|(_, value)| safe_value(value.trim_matches('"')))
        .unwrap_or("unknown")
}

fn desktop_name(value: &str) -> &'static str {
    for name in value.split(':') {
        match name.to_ascii_lowercase().as_str() {
            "x-cinnamon" | "cinnamon" => return "Cinnamon",
            "gnome" => return "GNOME",
            "kde" => return "KDE Plasma",
            "xfce" => return "Xfce",
            "mate" => return "MATE",
            "lxqt" => return "LXQt",
            "sway" => return "Sway",
            "hyprland" => return "Hyprland",
            _ => {}
        }
    }
    "unknown"
}

pub fn report() -> String {
    let release = std::fs::read_to_string("/etc/os-release").unwrap_or_default();
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
    let session = crate::platform::linux_session_name();
    let mut compositor = None;
    let mut input_shape = None;
    let mut xi2 = None;
    let mut pen_available = None;
    let mut mouse_available = None;
    // Do not connect to XWayland as though it were a native X11 session.
    if session == "x11" {
        if let Ok((conn, screen)) = x11rb::connect(None) {
            compositor = Some(crate::platform::ensure_compositor(&conn, screen).is_ok());
            input_shape = Some(
                conn.shape_query_version()
                    .ok()
                    .and_then(|cookie| cookie.reply().ok())
                    .is_some_and(|version| {
                        (version.major_version, version.minor_version) >= (1, 1)
                    }),
            );
            xi2 = Some(
                conn.xinput_xi_query_version(2, 1)
                    .ok()
                    .and_then(|cookie| cookie.reply().ok())
                    .is_some_and(|version| {
                        (version.major_version, version.minor_version) >= (2, 1)
                    }),
            );
            if xi2 == Some(true) {
                if let Ok((pen, mouse)) = crate::input::linux_device_availability(&conn) {
                    pen_available = Some(pen);
                    mouse_available = Some(mouse);
                }
            }
        }
    }
    let report = json!({
        "app": "DigiPen",
        "version": env!("CARGO_PKG_VERSION"),
        "os": release_field(&release, "ID"),
        "os_version": release_field(&release, "VERSION_ID"),
        "architecture": std::env::consts::ARCH,
        "desktop": desktop_name(&desktop),
        "session": session,
        "compositor_available": compositor,
        "input_shape_available": input_shape,
        "xinput2_1_available": xi2,
        "pen_candidate_detected": pen_available,
        "mouse_candidate_detected": mouse_available,
        "shortcuts_registered_in_this_process": crate::input::linux_shortcuts_registered(),
        "hardware_test_required": true
    });
    serde_json::to_string_pretty(&report).unwrap_or_else(|_| "{}".into())
}

/// Keep ownership of the X11 clipboard while the application is running.
pub fn copy() -> Result<(), String> {
    let mut clipboard = CLIPBOARD
        .lock()
        .map_err(|_| "Clipboard is unavailable".to_owned())?;
    if clipboard.is_none() {
        *clipboard = Some(Clipboard::new().map_err(|err| err.to_string())?);
    }
    clipboard
        .as_mut()
        .ok_or_else(|| "Clipboard is unavailable".to_owned())?
        .set_text(report())
        .map_err(|err| err.to_string())
}

pub fn shutdown() {
    if let Ok(mut clipboard) = CLIPBOARD.lock() {
        drop(clipboard.take());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_fields_and_desktop_are_sanitised() {
        let release = "ID=linuxmint\nVERSION_ID=\"22.1\"\nPRETTY_NAME=\"Private name\"";
        assert_eq!(release_field(release, "ID"), "linuxmint");
        assert_eq!(release_field(release, "VERSION_ID"), "22.1");
        assert_eq!(release_field("ID=personal value", "ID"), "unknown");
        assert_eq!(desktop_name("X-Cinnamon"), "Cinnamon");
        assert_eq!(desktop_name("custom-personal-desktop"), "unknown");
    }
}
