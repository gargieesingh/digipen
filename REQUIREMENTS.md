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
  hide ink, clear. (**OPEN:** confirm exact menu contents.)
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
  smoothing level, autostart on/off, check for updates, quit.
- **Hide ink:** option to hide ink without deleting it.
- **Persistence:** **nothing is saved.** Reopening DigiPen starts with a blank screen.
- **Screenshot:** annotated screen copied to the clipboard.
- **Language:** English only.
- **Settings window:** none in v1 (settings live in the tray menu).

## 7. Non-functional

- **Ink feel:** should feel like real ink (very low latency).
- **Resources:** low RAM and CPU usage.
- **Global input hook:** approved (needed for pen auto-draw).
- **Telemetry:** Sentry — crash reports + usage stats; the user can turn it off.
- **Auto-update:** wanted. Repo is private; updates will be served from a future public
  `digipen-releases` repo.
- **Code signing:** none for now (SmartScreen "unknown publisher" warning is acceptable).
- **Accessibility:** **OPEN.**

## 8. Process

- Code is written in Claude cloud sessions; the client tests locally on Windows with Claude Code.
- Work directly on one branch.
- Client reviews after **each feature**.
- GitHub Actions builds the Windows installer automatically.

## 9. Future (not in v1 — listed only so the architecture allows them)

Whiteboard, saving (local PNG), notes mode (notes saved), live collaboration over the
internet, stickers, rulers/protractors, math recognition, profiles, mobile/web version,
touch input, Linux (v2), macOS.

## 10. Open questions

1. Accessibility needs for v1.
2. Exact contents of the toolbar's menu (section 4).
3. Where the telemetry on/off switch lives (tray menu does not list it yet).
4. Auto-update in v1 before `digipen-releases` exists: build it now and activate later, or postpone?
