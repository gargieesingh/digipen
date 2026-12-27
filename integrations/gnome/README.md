# DigiPen shared ink trial for GNOME

Use only in a disposable GNOME Wayland test account on Shell 50 or 51.
This replaces the drawing prototype in PR #22. Do not install both.
Windows, X11 and the Wayland launcher never load this extension.

From a clean checkout with Node 22 and pnpm, run the following in the repository root.

```sh
pnpm install --frozen-lockfile
node apps/desktop/build-gnome.mjs
uuid=digipen-probe@gargieesingh.github.io
dest="$HOME/.local/share/gnome-shell/extensions/$uuid"
mkdir -p "$(dirname "$dest")"
mkdir "$dest" && cp integrations/gnome/{metadata.json,extension.js,renderer.js,toolbar.js,dist/ink.js} "$dest/"
```

Log out and back into the test account. Run
`gnome-extensions enable digipen-probe@gargieesingh.github.io`.
Choose **Draw** to capture input. Stop, Escape, overview, display changes and the
15 second safety timeout release capture. Disable with
`gnome-extensions disable digipen-probe@gargieesingh.github.io`.
Disabling discards this session.

## Controls

- Pick a tool, one of five sizes and a colour. Use the chevrons to page through
  the desktop palette. Pressure toggles stylus pressure for future strokes.
- Shape opens a row of shapes. Choose Outline, Fill or Sketch for closed shapes.
  Drag an arrow between two shapes to connect them.
- Select and drag to move. Shift-click to extend a selection. Drag a corner
  to resize. A colour changes the selection. Delete, Clear, Undo and Redo
  operate on the shared scene.
- Laser trails disappear three seconds after release and never enter history.
- Choose Text, then click to create or edit a label. Enter accepts, Shift+Enter
  inserts a line, and Escape cancels the edit. Press Escape again to stop.
  Switching tools, leaving the field or ending capture accepts the draft.

## GNOME boundary and limits

Shell paints one shared Editor scene on separate Cairo surfaces in logical
stage coordinates. The toolbar opens on the display under the pointer. Reconfiguring
displays ends capture and rebuilds the surfaces. Annotations keep their
coordinates, so a disconnected output can leave ink outside the visible area.
Clear operates on all displays. The trial limits scenes to 64 elements,
labels to 512 characters and strokes or laser bursts to 2048 samples.
It remains a manual, opt-in extension outside the desktop installer.

During capture, [Clutter device tools](https://mutter.gnome.org/clutter/method.Event.get_device_tool.html)
identify tablet events. The [pressure axis](https://mutter.gnome.org/clutter/enum.InputAxis.html)
comes from [event axes](https://mutter.gnome.org/clutter/method.Event.get_axes.html).
Missing or invalid values use 0.5. An identified pen during drawing does
not demonstrate that idle hover reliably precedes contact in other applications.
Automatic activation is disabled. There is no always-on device listener.

## Validation

CI uses two virtual outputs in disposable Shell 50 and 51 sessions. The probe
emits toolbar actions, feeds synthetic input and checks mixed Cairo painting,
bindings, history, text focus, laser expiry, display rebuild and cleanup.
Before enabling automatic switching or claiming hardware support, test:

1. On a real tablet verify pressure ramps, pressure disabled, proximity in/out,
   the first stroke, switching to a mouse and unexpected device removal.
2. Cross monitors with different scales, move the primary display and unplug
   during drawing and text entry. Confirm focus returns and no surface traps input.
3. Verify text composition, long labels, palette accessibility, glow and line
   quality at normal and fractional scale. Check frame times on a full scene.
4. Require explicit opt-in and a reliable manual escape before trying automatic
   entry. Confirm no capture while idle, locked or in overview.
