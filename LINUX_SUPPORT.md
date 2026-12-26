# DigiPen Linux preview

**Experimental X11 support only.** Windows remains the stable release. A successful software build does not prove physical pen compatibility.

## Start here

Use a current Linux Mint Cinnamon X11 desktop on x86-64, with desktop compositing enabled. Debian 12 Xfce/X11 and Ubuntu Xorg are additional targets to validate, not currently certified configurations. Packages are built against Ubuntu 22.04 (WebKitGTK 4.1). Fedora X11/RPM and other X11 desktops need testing. Native Wayland, XWayland, ARM and non-compositing X11 sessions are not supported by this preview.

Check your session before running:

```sh
echo "$XDG_SESSION_TYPE"
```

It must report `x11`. Do not run as root, change input-device permissions, or disable Wayland security features.

## Preview packages

After the packages job and all its prerequisites pass in the Linux native checks workflow, download the CI artifact named `DigiPen-linux-x11-preview-amd64` from the corresponding GitHub Actions run. The archive contains the .deb, .rpm and .AppImage files. These are test builds, not a stable release. For the private repository, access is required to download.

- Debian/Ubuntu/Mint: from a terminal in the extracted package folder, use `sudo apt install ./<filename>.deb`.
- RPM-based systems: from the extracted package folder use `sudo dnf install ./<filename>.rpm` after confirming that the WebKitGTK 4.1 runtime is available.
- AppImage: `chmod +x <filename>.AppImage`, then `./<filename>.AppImage`. On systems without FUSE, try the AppImage's `--appimage-extract-and-run` option; distribution compatibility still needs testing.

Replace `<filename>` with the actual downloaded filename. The installer may require administrator privileges, but DigiPen itself must run as the normal desktop user.

## How to use

- Ctrl+Shift+D opens drawing mode.
- Esc returns to pass-through when not editing text.
- Ctrl+Alt+Shift+D is an emergency exit that immediately closes DigiPen and releases every overlay. Unsaved ink will be lost; use only if normal recovery is unavailable.
- XInput2 2.1 physical pen and mouse events are intended to switch modes automatically. Pen contact/hover reporting depends on the hardware and driver. Direct touch and synthetic XTEST motion are not treated as pen input.
- The tray menu can show/hide the toolbar, clear ink, configure pressure and Smoothing, copy compatibility diagnostics or quit. Desktop environments that do not display a tray can still use the draw and emergency shortcuts.

Windows-specific Alt-hold drawing, native shortcut forwarding and exact toolbar hit testing still need parity checks on real hardware. Existing shared drawing, shapes, selection, text and laser logic is reused, but Linux input and rendering must be validated.

## Compatibility diagnostics

Use the tray item **Copy compatibility diagnostics** or run `digipen --diagnostics` in a terminal (for an AppImage, append `--diagnostics` to its invocation). The terminal command can run even on an unsupported display session without creating any overlay. Review the resulting JSON before sharing it in an issue. It contains technical capability flags, OS ID/version, architecture, desktop/session and whether pen/mouse candidates are detected. It contains no raw device names, keys, handwriting, screenshots, paths or personal files. Detection of a candidate does not prove that pen switching works.

If DigiPen cannot start safely, launch it from a terminal for an explanation. An absent compositor, unsupported session or conflicting shortcut must not leave an input-blocking overlay. If the X11 monitor fails or compositing stops, DigiPen exits to make the desktop accessible.

## Test checklist

| Environment | Gate |
| --- | --- |
| Windows 10/11 | Existing installer, repeat pen/mouse switching, all tools, toolbar hit-testing and laser fade still work |
| Mint Cinnamon X11 | First physical hardware beta target |
| Debian Xfce X11 | Validate packaging, transparency, pen and input switching |
| Ubuntu Xorg | Validate packaging and window manager |
| Fedora X11 | Validate RPM and runtime compatibility |
| GNOME/KDE Wayland | Separate feasibility investigation, not supported by this preview |

Record pass/fail and the diagnostic JSON. Do not mark the preview stable until a real tablet and built-in digitizer have been tested.

1. Launch in normal mode; the desktop must accept clicks and keys.
2. Hover the pen, write, switch to mouse/touchpad, hover the pen again. Repeat at least 20 times. Ink must remain on screen when switching.
3. Draw using pen and then immediately tap each toolbar tool with the pen. It must not draw or erase over the toolbar.
4. Check clear/close and reopen, text focus, shapes, selections, connected arrows, sketch shading and laser fading after pen lift.
5. Test at 100%, 125%, 150%, 200% where supported; test dual monitors and bars near screen edges.
6. Disconnect and reconnect tablet while drawing; suspend/resume; try another USB port.
7. Confirm hotkey conflicts fail safely; test emergency exit and compositor loss only in a disposable desktop/VM.
8. Install each relevant package on a matching distribution, uninstall, reinstall and test startup.

A virtual X11 desktop in CI can automate overlay shape, stacking, click-through, manual shortcuts and fail-safe behaviour. It cannot validate physical stylus proximity, pressure, vendor drivers, fractional DPI, or true multi-monitor setups. A Mint VM with supported USB passthrough is useful; a native Mint/X11 tester is the strongest evidence.

## Wayland and software stores

Wayland restricts observation of other applications' input. Layer-shell overlays may be viable on certain compositors, but do not themselves provide global pen detection; GNOME and KDE are separate investigations. XWayland is not a workaround. See [Wayland and store feasibility](docs/linux/wayland-and-stores.md) for the investigation and rollout gates. Investigate permissioned compositor APIs and a safe manual mode, without relaxing security. Do not ship a fake Wayland implementation.

GitHub beta artifacts are the first delivery step. Flathub, Snap Store and AUR publishing require separate packaging, license/repository visibility and publisher review, and supported security permissions. Do not publish until native testing passes. AppImage, deb and rpm are not proof of store approval. Preserve Windows v1 rollback; version v2 beta only when the Linux beta is approved.
