# Shared drawing migration • 26 December 2026

## Review order

Start with #24 (behavior), #25 (command replay), #26 (geometry), then #27
(opt-in host). Review the tool adapter last. Each PR targets its predecessor.
After each merge, confirm the next diff against main before merging. Prefer
preserving ancestry. If squash merging, rebase the remaining unique commits
rather than blindly merging the stacked branches.

## Decision and scope

The existing Editor interprets samples, constructs shapes, tracks changes and
applies undo. Canvas paints the result. Windows and X11 still use the Tauri
controller, desktop toolbar and Rust history across monitors. The only shared
production change moves the existing shape trace computation into shapePlan.

The opt-in Wayland path uses one bundled TypeScript entry hosted in WebKitGTK.
GTK owns the layer, input region, lock, shortcut, deadline and watchdog. Pen
samples stay in the view. No per-point IPC, filesystem drawing exchange or
background service is required. The host can stop capture even if JavaScript
stalls. No keyboard grab. The legacy Cairo path is still the default.

We chose a trial of this host because it runs the same editor and renderer.
A native rewrite would duplicate working behavior while the old editor remains
in service. A remote drawing service would add ordering, backpressure and
disconnect recovery to every gesture. The SVG test checks the filled contour,
not independent rasterization. GNOME Shell cannot be assumed to host this view.

## Run and roll back

On Linux build the desktop frontend before Cargo. The Linux Vite build emits
dist/wayland.js. Cargo embeds it at build time. Direct Cargo builds without a
bundle leave the opt-in path unavailable. The launcher rejects an empty bundle
or a bundle larger than 120,000 bytes before exec. The first trial emitted
31.89 kB before gzip. Watch this limit as tools are added.

On a non-root layer-shell session with the normal preview dependencies and
WebKit2 4.1 introspection (Debian/Ubuntu gir1.2-webkit2-4.1), launch
`digipen --shared-ink`. Choose Draw. Stop restores the toolbar-only input
region. Capture expires after 30 seconds. Exit closes the session. Relaunch
without the flag to use Cairo. In-memory annotations are session-local, so
do not switch during important work. No change to store packages is implied.

## Evidence and remaining gates

- #25 frontend job 160678191231 ran 109 engine tests and 8 desktop tests.
  On that runner 100 synthetic diamond outlines took 0.197 ms median and
  1.354 ms p95 over 50 warmed batches. This measures geometry only.
- Run `pnpm test`, then build the Linux executable and set DIGIPEN_BINARY to
  its absolute path before running `bash experiments/wayland/smoke.sh`.
  The private compositor uses synthetic input. Never redirect the test to a
  user's session.
- Before changing defaults, compare cold startup, resident memory, idle CPU
  and p50/p95 input-to-presentation on the same hardware. Test fractional
  scaling, monitor changes, real pressure, timeout mid-stroke, a crashed view,
  focus recovery and repeated pen/mouse switching. Check Windows and X11 on
  actual tablets. Investigate regressions above 10%. Block rollout on stuck
  input, hidden controls, missing edits or history corruption.
- Keep multi-monitor coordination, keyboard focus, GNOME and store work
  separate. Leave Cairo available until there is real release evidence.

## Tool adapter

While Draw is active, cycle the first button on row two through Pen,
Highlighter, Eraser, Select, Laser and (on supported compositors) Text.
The second cycles shapes. The remaining buttons change fill, color and size.
The top row keeps Stop, Redo, Delete selection, Undo, Clear and Exit available.
Undo tracks six local edits. A fresh edit discards redo. This does not
coordinate history across surfaces.

Text requires layer-shell protocol 4 and an on-demand focus API. Only the
Text tool requests focus on click. Stop and expiry restore keyboard mode
NONE. Enter accepts, Shift+Enter adds a line, Escape restores the original
value. Validate keyboard layout, composition, focus return and timeout with
real users before enabling this path by default.

The Sway test initially found no pen stroke using a headless output alone.
Running Sway inside a private Xvfb display with a pointer seat made button
presses work. The first pixel check still accepted a single dot. The adapter
test now uses xdotool on that private Xvfb display to deliver motion while
pressed and checks three regions during contact and after release.
Xwayland is off, DISPLAY is unset before DigiPen starts, and the client uses
Wayland. Check active, live, pen, undone and idle frame bounds in CI if this
regresses. No user desktop screenshots are collected.
