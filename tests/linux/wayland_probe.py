"""Opt-in Wayland capability inventory. Does not create a window or grab input."""
import json
import os
import subprocess


def query(*args):
    try:
        return subprocess.check_output(
            args, timeout=6, stderr=subprocess.DEVNULL, text=True
        )
    except (OSError, subprocess.SubprocessError):
        return None


def capabilities(protocols, portal):
    def available(output, interface):
        return None if output is None else interface in output

    return {
        "layer_shell": available(protocols, "zwlr_layer_shell_v1"),
        "tablet": available(protocols, "zwp_tablet_manager_v2"),
        "global_shortcuts": available(portal, "org.freedesktop.portal.GlobalShortcuts"),
        "native_wayland_supported": False,
    }


if __name__ == "__main__":
    if os.getenv("XDG_SESSION_TYPE") != "wayland" or not os.getenv("WAYLAND_DISPLAY"):
        raise SystemExit("Run in a Wayland desktop session as the logged-in user.")
    protocols = query("wayland-info")
    portal = query(
        "gdbus", "introspect", "--session",
        "--dest", "org.freedesktop.portal.Desktop",
        "--object-path", "/org/freedesktop/portal/desktop",
    )
    print(json.dumps(capabilities(protocols, portal), indent=2))
