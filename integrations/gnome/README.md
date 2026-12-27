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
Choose Draw and drag. Cycle the pen button for highlighter or eraser.
Color and Size cycle shared presets. Try Undo, Redo and Clear.
Stop, Escape, overview, monitor changes and the 15 second limit release capture.
Disable with `gnome-extensions disable digipen-probe@gargieesingh.github.io`.
Disabling discards this session.

The primary display uses the same Editor, local history and stroke outlines
as the optional WebKit host. Shell paints those outlines using Cairo.
To bound work on the compositor thread the trial stops at 2048 samples per
stroke and asks for undo or clear at 64 elements. Pressure is fixed.
Shapes, text, full desktop toolbar parity and hardware validation are pending.
The CI probe checks synthetic input, interruption, history and cleanup.
It cannot establish stylus compatibility or visual parity.
