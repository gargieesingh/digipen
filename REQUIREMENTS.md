# DigiPen — Requirements (v1)

Single source of truth for what DigiPen v1 must do. Nothing outside this file is built
without the client's confirmation. Items marked **OPEN** still need an answer.

## 1. Product

- **Name:** DigiPen (working name, may change later).
- **What it is:** a screen annotation utility — draw/annotate on top of anything on the desktop.
- **Users:** everyone, mainly teachers, students, online teachers, YouTubers; also presenters.
- **Business:** built for the owner's own use first; later likely sold (probably freemium).
- **Source:** closed source.
- **Branding:** no logo or brand colors yet.
- **Key differentiators vs Epic Pen:** better draw ↔ pass-through UX (v1); whiteboard and
  saving/memory (future).
- **Deadline:** none.

## 2. Platform

- **v1:** Windows 10 and Windows 11 only.
- **v2:** Linux (Ubuntu, Fedora, Zorin OS, Linux Mint).
- **Later:** macOS, touch screens, tablet/mobile, web.
- **Test hardware:** Lenovo IdeaPad laptop + external monitor (2 displays), XP-Pen Deco V3
  (detected by Windows as a pen; 2 side buttons).
- **Tech stack:** Tauri 2 (Rust core) + React + TypeScript.

## 3. Modes and switching

- **Pass-through mode:** clicks go to apps underneath; ink stays visible; toolbar hidden.
- **Draw mode:** overlay captures input; toolbar visible.
- **Draw-mode indicator:** the toolbar itself (visible = draw mode, hidden = pass-through).
  Toolbar appears/disappears with a quick fade.
- **Pen auto-draw (default, cannot be turned off):** pen hover (~1 cm) → draw mode;
  mouse or touchpad movement → pass-through.
- **Hold-to-draw (mouse users):** hold **Alt** → draw mode + toolbar shown; release → pass-through.
- **Hotkeys (not customizable in v1):**
  - `Ctrl+Shift+D` → enter draw mode.
  - `Esc` → exit draw mode (does **not** clear ink).
  - No per-tool / per-color hotkeys.
- **No** idle-timeout auto-return to pass-through.
- **Pen upper side button:** eraser (partial eraser) **while held**. Lower button: no action.
- Overlay must not steal focus from the app underneath.

## 4. Toolbar

- **Placement:** horizontal bar at the **top** of the display that currently has the pen/cursor.
- **Style:** minimal flat, light theme, medium size, thin.
- **Visible in screen recordings and screenshots:** yes (not hidden from capture).
- **Always visible buttons:** pen, colors, shapes, laser pointer, eraser, undo, close (✕).
- **Colors on bar:** red, white, black, yellow, green + **More** button (opens 20 preset colors
  + custom color picker).
- **Shapes button:** opens a small list of all shapes.
- **Menu (everything else):** highlighter, text, select, redo, width, fill/outline, screenshot,
  hide ink, clear.
- **Close (✕):** closes toolbar and overlays and frees memory; DigiPen keeps running in the
  Windows tray ("show hidden icons"). While closed, pen hover does nothing.
  Reopened from the tray icon.

## 5. Tools

| Tool | Requirements |
|---|---|
| Pen | Pressure-sensitive (pressure can be turned off), light smoothing (adjustable) |
| Highlighter | Translucent marker |
| Eraser | Both stroke eraser and partial eraser; pen button uses partial |
| Laser pointer | Trail that fades after **2 seconds** |
| Text | One simple font; double-click a text item to edit it later |
| Shapes | Rectangle, square, circle (oval; Shift = perfect circle), triangle (drawn by dragging a box), line, arrow; filled or outline; Shift = perfect square/circle |
| Select | Click selects one item; Shift+click selects several; move, resize, delete, change color |

- **Width:** slider + 3 presets, **separate width and presets for each tool**.
- **Opacity control:** not needed.
- **Undo/redo:** **6 steps**, one shared history across all monitors.

## 6. Behavior and lifecycle

- **Multi-monitor:** supported in v1.
- **Autostart:** starts automatically with Windows after install (can be toggled in tray).
- **Tray menu:** show toolbar, hide toolbar, hide ink, clear all, pressure on/off,
  smoothing level, start with Windows on/off, send usage & crash reports on/off, quit.
- **Hide ink:** option to hide ink without deleting it.
- **Persistence:** **nothing is saved.** Reopening DigiPen starts with a blank screen.
- **Screenshot:** annotated screen copied to the clipboard.
- **Language:** English only.
- **Settings window:** none in v1 (settings live in the tray menu).

## 7. Non-functional

- **Ink feel:** should feel like real ink (very low latency).
- **Resources:** low RAM and CPU usage.
- **Global input hook:** approved (needed for pen auto-draw).
- **Telemetry:** Sentry — crash reports + usage stats; the user can turn it off from the tray menu.
- **Auto-update:** not in v1 (future version, via a public `digipen-releases` repo).
- **Code signing:** none for now (SmartScreen "unknown publisher" warning is acceptable).
- **Accessibility:** none in v1.

## 8. Process

- Code is written in Claude cloud sessions; the client tests locally on Windows with Claude Code.
- Work directly on one branch.
- Client reviews after **each feature**.
- GitHub Actions builds the Windows installer automatically.

## 9. Future (not in v1 — listed only so the architecture allows them)

Auto-update, whiteboard, saving (local PNG), notes mode (notes saved), live collaboration over the
internet, stickers, rulers/protractors, math recognition, profiles, mobile/web version,
touch input, Linux (v2), macOS.

## 10. Decisions made while building v1

Confirmed by the client (defaults from the build questionnaire):

1. **Eraser mode:** clicking Eraser opens a Partial / Stroke choice; the last choice is remembered.
2. **Deleting a selection:** Delete or Backspace key, plus a trash button that appears on the toolbar
   while something is selected.
3. **Partial eraser on shapes and text:** shapes and text are erased whole; only pen and highlighter
   strokes are cut partially.
4. **Screenshot:** only the monitor under the pointer, without the toolbar.
5. **Text size:** the width slider sets the text size (presets 16 / 24 / 36 px).
6. **Tray "Show toolbar":** opens DigiPen directly in draw mode (toolbar visible).
7. **Smoothing levels (tray):** Off / Low / Medium / High, starting on Low.
8. **20 colors:** the Microsoft Paint palette.
9. **Width presets:** pen 2/4/8, highlighter 12/20/32, eraser 10/24/48, shapes 2/4/8 px.
10. **Colors:** the highlighter uses the current color; the laser is always red.
11. **Filled shapes:** filled with the same color as the outline.
12. **Sentry:** built in, off until a Sentry DSN is added as the `SENTRY_DSN` GitHub secret.

Chosen during the build — **to be confirmed by the client:**

- Drawing while the ink is hidden shows the ink again (so new strokes are never invisible).
- Text: Enter starts a new line; Esc or Ctrl+Enter finishes; a tap elsewhere finishes without
  starting new text. Draw mode stays open while text is being typed.
- Alt must be held on its own for 200 ms before it starts drawing (so Alt shortcuts never do).
- The laser shows a red dot under the pen or mouse while hovering.

## 11. Open questions

None.
