# Wayland feasibility and Linux store rollout

Date: 25 December 2026

## Findings

DigiPen's important feature is automatic pen/mouse switching while its overlay is click-through. It must also keep the desktop accessible if something fails. Native X11 permits observing global physical pointer activity through XInput2; the Wayland security model intentionally does not provide an equivalent generic passive background pointer observer.

- [Wayland tablet protocol](https://wayland.app/protocols/tablet-v2): proximity events identify the focused surface. A click-through overlay that is not receiving the input cannot assume that it will receive that event.
- [GTK3 Layer Shell](https://github.com/wmww/gtk-layer-shell): a candidate for a transparent desktop overlay with Tauri's GTK3 runtime on a compositor that supports layer-shell. It is not a global pointer observer. GNOME does not implement that protocol, so do not treat a KDE or wlroots prototype as universal.
- [Global Shortcuts portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.GlobalShortcuts.html): can request user-authorized shortcut registration on a compatible portal backend. This is a promising way to activate manual drawing mode.
- [Input Capture portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.InputCapture.html): designed around authorized capture sessions and activation/release rules. It is not a mechanism for silently observing all desktop pen activity.

These constraints make XWayland insufficient as a universal solution. Do not request root, direct access to all input devices, or disabled compositor security as a workaround.

## Proposed implementation experiments (not yet supported)

1. KDE/wlroots: create an isolated GTK3 layer-shell proof of concept, initialize the surface before mapping, verify transparency, monitor geometry, focus and empty input region. Avoid modifying shared React code. Confirm portal shortcut registration, revocation and emergency release.
2. Manual drawing mode on supported compositors: require explicit user activation, keep the overlay input region empty when idle, capture only in drawing mode, provide a visible escape and a portal shortcut. Treat automatic pen switching as unavailable unless a supported compositor mechanism actually exposes the necessary signals.
3. GNOME: investigate an explicit opt-in GNOME Shell integration separately. Do not bundle or install an extension without a separate review, supported-version matrix and user authorization. Determine whether a secure compositor-supported mechanism can supply the required inputs; if none exists, retain unsupported/manual-only status.
4. Test real pen proximity, mouse transitions, app focus, transparent rendering, monitor scaling, suspend/resume and uninstallation on each supported compositor. A nested compositor or virtual desktop is useful but not a substitute for hardware.

No Wayland backend has passed these experiments. The current startup guard intentionally rejects native Wayland instead of showing a deceptive or unsafe overlay.

## Store rollout

First provide unsigned experimental GitHub Actions preview artifacts for native X11 testers, then approved versioned releases with hashes, license, compatibility matrix, and reproducible source/build instructions.

- Flathub: explore a separate manifest built from reviewed public source, using the narrow permissions required by an X11-only app. A Wayland-only sandbox does not provide XInput2 access. Confirm acceptance and explain the implications of X11 permissions before submission.
- Snap Store: develop a separately tested snap and review the desktop/display interfaces and startup behaviour. Do not request broad device permissions simply to make automatic pen switching work.
- AUR: prepare a reviewed PKGBUILD targeting a publicly available release/source archive with checksums and dependencies; test it on a compatible Arch X11 desktop.
- Distribution-native repositories have separate maintainer, signing, policy and release processes. An RPM, deb or AppImage alone does not make DigiPen available in their graphical software stores.

Do not publish or claim support before the relevant preview hardware tests and publisher requirements are met. The current repository is private; the maintainer must choose when source/release assets can be made public and authorize store submission.

## Collect session evidence

On the target Wayland session run `python3 tests/linux/wayland_probe.py` with wayland-info and gdbus installed. Save the four flags alongside the compositor and version. Null means the tool or service could not be queried. True means an interface was advertised. It does not demonstrate permission, overlay safety or global pen detection. No device access, shortcuts or capture session are requested. Compare GNOME and KDE before choosing an implementation.
