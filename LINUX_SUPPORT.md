# DigiPen Linux preview

**Linux x86-64 preview.** Windows remains the stable release. A successful software build does not prove physical pen compatibility.

## Start here

Use a current Linux Mint Cinnamon X11 desktop on x86-64, with desktop compositing enabled. Debian 12 Xfce/X11 and Ubuntu Xorg are additional targets to validate, not currently certified configurations. Packages are built against Ubuntu 22.04 (WebKitGTK 4.1). Fedora X11/RPM and other X11 desktops need testing. For manual Wayland drawing see below. XWayland as a substitute for native X11, ARM and non-compositing X11 sessions are not supported by this preview.

Check your session before running:

```sh
echo "$XDG_SESSION_TYPE"
```

For the full toolbar it must report `x11`. Do not run as root, change input-device permissions, or disable Wayland security features.

## Manual Wayland drawing

For a native Wayland session on a compositor advertising GTK layer-shell, launch DigiPen normally. The launcher uses /usr/bin/python3 and GTK 3. On Ubuntu 24.04 install the runtime first.

```sh
sudo apt install python3-gi python3-gi-cairo python3-dbus gir1.2-gtk-3.0 gir1.2-gtklayershell-0.1
digipen
```

Select Draw on any output, then drag. All connected outputs enter drawing together. Click the colour or width to cycle presets. Stop restores desktop input and leaves the ink visible. Input also releases after 30 seconds. Undo removes the latest stroke, Clear removes all ink and Exit ends the session. A stalled UI process exits after ten seconds. Ink is temporary.

Use `digipen --shortcut` to request a toggle through the desktop portal. The compositor decides whether to grant a shortcut. The toolbar works without it. Native GNOME Wayland lacks layer-shell support. Use X11 for the full toolset, tray, automatic switching and multiple monitor support. The checks below for global input apply to X11 only.

## Shared ink trial

For a build from this branch on a layer-shell desktop, install the normal
Wayland dependencies above plus WebKitGTK introspection. On Ubuntu 24.04 run

```sh
sudo apt install gir1.2-webkit2-4.1
digipen --shared-ink
```

Click Draw to reveal the second row. Cycle the tool and shape buttons,
then choose fill, colour and size. Stop or the 30 second timeout returns
pointer control to the desktop. Text requires on-demand keyboard focus and
layer-shell protocol 4. Undo and redo track 25 edits per surface.
The trial shares tool choices and extends freehand strokes across outputs. Each
output has controls because the compositor may not expose the global cursor.
History is local to each WebKit surface. A stroke crossing two outputs needs
Undo on each. Automatic switching is unavailable. Adding or removing an output
ends the temporary Wayland session to release input safely.

If the trial fails, exit and start `digipen` without the flag. Switching
sessions discards temporary ink. Older release downloads may lack this option.
GNOME Shell 50 and 51 have a [separate opt-in extension](integrations/gnome/README.md) with manual capture, multi-monitor ink, shapes, selection, labels and laser. The extension is outside the Linux packages. Automatic pen activation remains disabled.
See [migration notes](docs/shared-ink.md) before changing any defaults.

## Preview packages

Download installers from [GitHub Releases](https://github.com/gargieesingh/digipen/releases).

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
| Wayland | Manual layer-shell preview. GNOME uses a separate experimental extension |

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

## Software stores

Local Flatpak, Snap and Arch packaging targets X11 only. See [validation steps](experiments/README.md). No submissions have been made.
