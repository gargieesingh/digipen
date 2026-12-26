# DigiPen GNOME Shell proof of concept

This opt-in experiment runs independently of DigiPen 1.0.0. It is for a disposable GNOME Wayland test account on Shell 50 or 51. It does not start the desktop app or change its launcher. Only the primary display is targeted.

## Test manually

From the repository root, in a fresh test account, copy the two extension files. The mkdir intentionally refuses to overwrite an existing installation.

```sh
uuid=digipen-probe@gargieesingh.github.io
dest="$HOME/.local/share/gnome-shell/extensions/$uuid"
mkdir -p "$(dirname "$dest")"
mkdir "$dest" && cp integrations/gnome/{metadata.json,extension.js} "$dest/"
```

Log out and back in. Run `gnome-extensions enable digipen-probe@gargieesingh.github.io`. Use a test desktop with an editor underneath.

1. Click Draw. Drag across the editor. Check for a red trace without selecting text underneath. The latest drag replaces the last trace and keeps at most 512 points.
2. Observe Tablet when Clutter supplies a tablet tool, or Pointer otherwise. Pointer is inconclusive. There is no background tablet listener or automatic switching.
3. Press Escape or click Stop. Check that text selection works again under the trace. Repeat and wait 15 seconds without pressing Stop. The timeout needs a responsive Shell.
4. Try Overview, lock/unlock, changing monitor layout, disabling mid-drag and enabling again. Check for stale blocks, duplicate controls and errors. Verify with 100% and fractional scaling.
5. Run `gnome-extensions disable digipen-probe@gargieesingh.github.io` to remove all visible controls and ink. Use the Extensions app to uninstall the local copy.

## Automated scope

The GNOME workflow mounts the source read-only in disposable Fedora containers. Its test-only subclass uses synthetic events and inspects actor state, input release, timeout and cleanup. This cannot verify real tablet proximity, actual clicks reaching another application, visual transparency or recovery from a Shell crash. Do not install the test subclass on a real desktop. No store submission or public support claim.
