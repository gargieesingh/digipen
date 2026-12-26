# Linux integration checks

The launcher embeds the Wayland sources. Store recipes target X11 only. No recipes publish software.

## Checks from the repository root

```sh
python3 -B -m unittest discover -s experiments/wayland
python3 -B -m unittest discover -s experiments/stores
```

Eight local fixture tests cover idle input, stroke boundaries, timeout, cancellation, session closure, package validation and recipe generation. They do not exercise GTK, a real portal, package managers or physical devices.

## Wayland evaluation

Use an unprivileged account on a disposable Linux desktop with Python 3, PyGObject, GTK 3, GTK Layer Shell with keyboard mode support, python3-gi-cairo, python3-cairo and python3-dbus. Run the existing tests/linux/wayland_probe.py from current main first. A compositor without layer-shell cannot use this experiment. Do not force XWayland or install a GNOME Shell extension.

1. With Sway, grim, dbus-run-session, timeout and Pillow installed, run `DIGIPEN_BINARY="$PWD/apps/desktop/src-tauri/target/release/digipen" bash experiments/wayland/smoke.sh`. This checks for a visible toolbar over an unchanged headless desktop. It does not verify pointer routing.
2. On a compatible real Wayland session run `digipen`. Idle input is limited to the top-left toolbar. Click Draw, drag, Stop, then verify that clicks reach another app. Ink should remain visible. Clear removes ink and Exit closes the window. Drawing expires after 30 seconds even mid-stroke. Use Ctrl+C in the launching terminal if necessary.
3. Run again with `--shortcut`. Approve or decline the desktop prompt. Ctrl+Shift+D is a suggestion, the desktop controls the assignment. Test activation, cancellation, revocation, focus, screen scaling and exit. No global key hook is installed.
4. Before integration verify behaviour on KDE and wlroots, transparent rendering, multi-monitor geometry, recovery after sleep and compositor loss. A stalled event loop can delay the timer. An independent fail-safe is required before shipping. The next implementation step is to reuse the existing canvas and tools with a separately gated native backend.

## Local X11 package evaluation

Use an amd64 Linux VM. Start with a trusted, reviewed DigiPen deb and its expected SHA-256 from an independent release record. Never execute unknown packages. Choose a new output directory outside the checkout.

```sh
python3 experiments/stores/stage.py "$DEB" "$EXPECTED_SHA256" "$HOME/digipen-stage"
cd "$HOME/digipen-stage"
(cd flatpak && flatpak-builder --user --install build com.digipen.app.json)
flatpak run com.digipen.app --diagnostics
(cd snap && snapcraft pack)
# On an Arch test VM with base-devel and the declared dependencies installed
(cd arch && makepkg)
```

The local Flatpak recipe expects GNOME Platform and SDK 49 and checks for missing libraries. If it fails, package the missing dependencies with verified sources. Do not expose host libraries. The development Snap uses core24 and strict confinement. Check the generated interfaces, WebKit helpers, tray, shortcuts and X11 access in a disposable VM. For Arch, check the source archive layout, runtime dependencies and package conflicts in a clean chroot. These recipes are not submissions. Validate startup, click-through, emergency recovery, uninstall and physical hardware before promotion.

For distribution, verify licensing, public source availability, app ID ownership, versioning, icons and AppStream metadata. Replace local payloads with reviewed reproducible sources and checksums. Obtain maintainer approval for publisher identities and each submission. No stable release or store publication is authorised.
