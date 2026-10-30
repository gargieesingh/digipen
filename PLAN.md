# DigiPen v1 — Implementation Plan & System Design

This plan covers **exactly** the v1 scope in [`REQUIREMENTS.md`](./REQUIREMENTS.md) (Windows 10/11 only).
Anything not in the requirements is not built. Points the requirements don't settle yet are listed in
[§9 Decisions still needed](#9-decisions-still-needed) instead of being assumed.

---

## 1. Tech stack

| Layer | Choice | Why |
|---|---|---|
| App shell | **Tauri 2** | Small installer (~10 MB), low RAM, Rust core with full Win32 access |
| Core language | **Rust** (stable, MSVC toolchain) | Global input hooks, window control, screenshots, tray — all native |
| Win32 bindings | **`windows`** crate (Microsoft official) | Low-level mouse/keyboard hooks, window styles, monitor info |
| UI language | **TypeScript** (strict) | You already know it |
| UI framework | **React 18** + **Vite** | Toolbar and overlay UI |
| UI state | **Zustand** | Tiny, simple store per window |
| Styling | **Tailwind CSS** | Fast minimal-flat light design |
| Icons | **Lucide** | Clean thin-line icons, matches the "thin" toolbar look |
| Ink smoothing | **perfect-freehand** | Pressure-sensitive, smooth stroke outlines |
| Rendering | **HTML Canvas 2D** (low-latency `desynchronized` context) | Fast, simple; hidden behind an interface so it can be swapped later |
| Tray / autostart / single instance | Tauri built-in tray + `tauri-plugin-autostart` + `tauri-plugin-single-instance` | Official, maintained |
| Settings file | `tauri-plugin-store` (JSON in `%APPDATA%\DigiPen`) | Remembers tray settings (not drawings) |
| Screenshot | **`xcap`** crate (capture) + **`arboard`** crate (clipboard) | Capture a monitor and copy the image |
| Crash reports + usage stats | **Sentry** (`sentry` Rust crate + `@sentry/browser`) | Chosen service; can be turned off |
| Tests | **Vitest** (TypeScript), `cargo test` (Rust) | Engine and state-machine logic tested without a screen |
| Lint / format | ESLint + Prettier, `cargo fmt` + `clippy` | Consistent code |
| Installer | Tauri bundler → **NSIS `.exe`** installer | Standard Windows installer |
| CI | **GitHub Actions** (`windows-latest`) | Builds the installer for you on every push |
| Package manager | **pnpm** | Fast, workspace support |

---

## 2. Architecture overview

DigiPen is **one process** containing a **Rust core** and several **WebView windows**.

```
┌──────────────────────────────────────── DigiPen.exe ────────────────────────────────────────┐
│                                                                                             │
│  ┌──────────────────────────────────── RUST CORE ────────────────────────────────────────┐  │
│  │                                                                                       │  │
│  │  ┌──────────────────┐  intents   ┌───────────────────┐  commands  ┌───────────────┐   │  │
│  │  │  Input Hooks     │──────────▶│  Mode Controller  │──────────▶│ Window Manager│   │  │
│  │  │  (own thread)    │           │  (state machine — │           │ • overlays    │   │  │
│  │  │ • mouse LL hook: │           │   single source   │           │   per monitor │   │  │
│  │  │   pen vs mouse   │           │   of truth)       │           │ • toolbar     │   │  │
│  │  │ • keyboard LL    │           └─────────┬─────────┘           │ • click-thru  │   │  │
│  │  │   hook: Ctrl+    │                     │ state              │ • fade/show   │   │  │
│  │  │   Shift+D, Esc,  │                     ▼                    └───────────────┘   │  │
│  │  │   Alt hold       │           ┌───────────────────┐                              │  │
│  │  └──────────────────┘           │  Event Bus (emit) │──▶ all WebViews              │  │
│  │                                 └───────────────────┘                              │  │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  ┌────────────┐  │  │
│  │  │ Shared Tool State│  │ Global History   │  │ Tray Menu +      │  │ Screenshot │  │  │
│  │  │ (tool, colors,   │  │ (last 6 actions, │  │ Settings Store   │  │ Service    │  │  │
│  │  │  widths, fill)   │  │  across monitors)│  │ (settings.json)  │  │ (xcap +    │  │  │
│  │  └──────────────────┘  └──────────────────┘  └──────────────────┘  │  clipboard)│  │  │
│  │  ┌──────────────────┐                                              └────────────┘  │  │
│  │  │ Telemetry        │  (Sentry; no-op when turned off)                             │  │
│  │  └──────────────────┘                                                              │  │
│  └──────────────────────────────▲─────────────────────────────┬──────────────────────┘  │
│                    invoke() (JS → Rust)               emit() (Rust → JS)                 │
│  ┌──────────────────────────────┴─────────────────────────────▼──────────────────────┐  │
│  │                              WEBVIEW WINDOWS (React + TS)                         │  │
│  │                                                                                   │  │
│  │   ┌─────────────────────┐   ┌─────────────────────┐   ┌───────────────────────┐   │  │
│  │   │ Overlay: Monitor 1  │   │ Overlay: Monitor 2  │   │ Toolbar               │   │  │
│  │   │ (laptop screen)     │   │ (external monitor)  │   │ horizontal, top of    │   │  │
│  │   │  Ink Engine         │   │  Ink Engine         │   │ the active monitor,   │   │  │
│  │   │  • scene            │   │  • scene            │   │ visible only in draw  │   │  │
│  │   │  • tools            │   │  • tools            │   │ mode (fade in/out)    │   │  │
│  │   │  • renderer         │   │  • renderer         │   │                       │   │  │
│  │   └─────────────────────┘   └─────────────────────┘   └───────────────────────┘   │  │
│  └───────────────────────────────────────────────────────────────────────────────────┘  │
│                                                                                         │
│   Windows tray icon ("Show hidden icons") — stays alive even after the toolbar ✕        │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

### Responsibilities

| Component | Where | Owns |
|---|---|---|
| **Input Hooks** | Rust, dedicated thread with a Win32 message loop | Watching global mouse/keyboard input and turning it into *intents* (never logs or stores input) |
| **Mode Controller** | Rust | The current mode (pass-through / draw / drawing) and the reason for it. Every mode change goes through here. |
| **Window Manager** | Rust | Creating/destroying overlays and toolbar, click-through on/off, topmost, no-activate, placing the toolbar on the active monitor |
| **Shared Tool State** | Rust (broadcast to all windows) | Current tool, current color, per-tool width + presets, fill/outline, pressure on/off, smoothing level |
| **Global History** | Rust | The order of the last **6** undoable actions across all monitors |
| **Tray + Settings** | Rust | Tray menu, `settings.json` (only settings — drawings are never saved) |
| **Screenshot Service** | Rust | Capture monitor → copy PNG to clipboard |
| **Telemetry** | Rust + WebViews | Sentry crash reports + usage stats, fully disabled when off |
| **Overlay window** (×1 per monitor) | WebView | Pointer input, the Ink Engine, rendering this monitor's ink |
| **Toolbar window** | WebView | Buttons, color/shape/menu popovers; sends user choices to Rust |

### Key design rules

1. **Rust owns the mode.** The hooks live in Rust, so Rust decides mode; WebViews only display it.
2. **Ink never leaves the overlay.** Pointer events → engine → canvas all happen inside the overlay WebView. Only small control messages cross IPC. This is what keeps latency low.
3. **Each monitor has its own overlay and its own scene.** Correct DPI per monitor, simple coordinates.
4. **The Ink Engine has no Tauri code.** It is a plain TypeScript package — testable in a browser and reusable later (whiteboard, Linux, macOS, web).
5. **Nothing is saved to disk except settings.** Drawings live only in memory.

---

## 3. Windows and their properties

### 3.1 Overlay window (one per monitor)

| Property | Value | Purpose |
|---|---|---|
| Size/position | Exactly the monitor's full bounds (covers the taskbar too) | Annotate anywhere |
| Transparent, no frame | yes | Desktop visible behind ink |
| Always on top | yes | Above other apps |
| Skip taskbar / Alt-Tab | `skip_taskbar` + `WS_EX_TOOLWINDOW` | Invisible as an "app window" |
| No-activate | `WS_EX_NOACTIVATE` | Drawing never steals focus from the app underneath (except while typing text, §5.10) |
| Click-through | `WS_EX_TRANSPARENT` toggled via `set_ignore_cursor_events` | On in pass-through, off in draw mode |
| Canvases | 2 stacked canvases (committed + live), sized × devicePixelRatio | Sharp ink, fast drawing |

### 3.2 Toolbar window

| Property | Value |
|---|---|
| Shape | Horizontal thin bar, medium size, minimal flat, light theme |
| Position | Top-center of the monitor that has the pen/cursor |
| Visibility | Shown (quick fade in) in draw mode; hidden (fade out) in pass-through |
| Always on top | Above the overlays |
| Click-through | Never — always clickable |
| No-activate | yes — clicking it doesn't steal focus |
| Visible in screen recordings | yes |

**Toolbar layout (left → right):**

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│ ✏️Pen │ ●Red ●White ●Black ●Yellow ●Green [More▾] │ ⬚Shapes▾ │ 🔴Laser │ ⌫Eraser │ ↶Undo │ ☰Menu │ ✕ │
└───────────────────────────────────────────────────────────────────────────────────────┘
  More ▾  → 20 preset colors + custom color picker
  Shapes ▾ → rectangle, square, circle, triangle, line, arrow
  Menu ☰  → highlighter, text, select, redo, width (slider + 3 presets), fill/outline,
             screenshot, hide ink, clear
  ✕       → close DigiPen windows (stays in tray)
```

---

## 4. Mode Controller (state machine)

```
                     Ctrl+Shift+D  /  pen hover  /  Alt held
     ┌───────────────┐ ───────────────────────────────────────▶ ┌─────────────────────┐
     │ PASS_THROUGH  │                                          │ DRAW { reason }     │
     │ • click-thru  │ ◀─────────────────────────────────────── │ • captures input    │
     │ • toolbar     │   Esc  /  mouse/touchpad moved           │ • toolbar fades in  │
     │   hidden      │   (reason = Pen)  /  Alt released        └──────────┬──────────┘
     └───────────────┘   (reason = Alt)                          pointer   │   ▲ pointer
            ▲                                                       down   ▼   │ up
            │                                                    ┌─────────────────────┐
            │                                                    │ DRAWING { reason }  │
            │   exit requests while DRAWING are queued and       │ stroke in progress  │
            └─────────── applied right after pointer up ──────── │ (never interrupted) │
                                                                 └─────────────────────┘
     ┌───────────────┐
     │ CLOSED        │  after ✕ : no windows, hooks paused, pen hover does nothing.
     │ (tray only)   │  Tray "Show toolbar" → PASS_THROUGH
     └───────────────┘
```

**Draw reasons and their exit rules**

| Reason | Entered by | Exits on |
|---|---|---|
| `Hotkey` | Ctrl+Shift+D | Esc |
| `Pen` | Pen hovering/touching | Mouse/touchpad movement, or Esc |
| `Alt` | Alt held (alone) | Alt released, or Esc |

```rust
enum Mode   { Closed, PassThrough, Draw(Reason), Drawing(Reason) }
enum Reason { Hotkey, Pen, Alt }
enum Intent {
    HotkeyDraw, Escape, PenSeen, MouseSeen, AltDown, AltUp,
    StrokeStart, StrokeEnd, CloseClicked, ShowFromTray,
}
// fn next(mode, intent) -> (Mode, Vec<Effect>)   ← pure function, fully unit-tested
enum Effect { SetClickThrough(bool), ShowToolbar(MonitorId), HideToolbar,
              CreateWindows, DestroyWindows, PauseHooks, ResumeHooks, Emit(ModeChanged) }
```

The transition function is **pure** (no Windows calls), so all mode logic is tested with `cargo test`.
A separate executor applies the `Effect`s to real windows.

---

## 5. Detailed data flows

### 5.1 Startup
```
Windows login (autostart) or user launches DigiPen
 1. single-instance check (second launch just focuses the running one)
 2. load settings.json → pressure on/off, smoothing, autostart, telemetry on/off
 3. init Sentry if telemetry is on
 4. create tray icon + menu
 5. enumerate monitors → create one overlay per monitor (click-through ON)
 6. create toolbar window (hidden)
 7. start Input Hooks thread
 8. mode = PASS_THROUGH ; broadcast tool state to all windows
→ The user sees nothing. The desktop works normally. Drawing starts on pen hover / Ctrl+Shift+D / Alt.
```

### 5.2 Pen auto-draw (the main flow)
```
XP-Pen comes within ~1 cm of the tablet → Windows Ink sends hover moves
   │
   ▼
[Mouse LL hook] event.dwExtraInfo has the pen signature (0xFF515700)
   → Intent::PenSeen  (sent over a channel; the hook returns immediately, never blocks input)
   │
   ▼
[Mode Controller] PASS_THROUGH → DRAW(Pen) → effects:
   • all overlays: click-through OFF
   • toolbar: move to top of the monitor under the cursor, fade in
   • emit "mode-changed"
   │
   ▼
Pen touches → overlay receives pointerdown (pointerType = "pen")
   → Intent::StrokeStart → DRAWING(Pen) → Ink pipeline (§5.4)
   → pointerup → Intent::StrokeEnd → DRAW(Pen)
   │
User moves the mouse / touchpad (no pen signature, moved > small threshold)
   → Intent::MouseSeen → PASS_THROUGH: click-through ON, toolbar fades out
   → ink stays visible; clicks go to the app underneath
```

### 5.3 Hotkeys and Alt hold
```
Keyboard LL hook sees:
  Ctrl+Shift+D           → Intent::HotkeyDraw → DRAW(Hotkey)
  Esc (only in DRAW)     → Intent::Escape     → PASS_THROUGH   (Esc swallowed only in draw mode)
  Alt down, held alone   → Intent::AltDown    → DRAW(Alt)
  Alt + any other key    → cancelled (so Alt+Tab, Alt+F4 keep working normally)
  Alt up                 → Intent::AltUp      → PASS_THROUGH
```

### 5.4 Ink pipeline (inside an overlay)
```
pointerdown / pointermove / pointerup  (pen or mouse)
   │  getCoalescedEvents()  → every sample, not just one per frame
   │  pressure (or constant if pressure is turned off), button state
   ▼
InputCollector → points [{x, y, pressure, t}] in monitor-local CSS px
   ▼
Active Tool (strategy pattern) ─ pen / highlighter / eraser / laser / shape / select / text
   ▼
LIVE canvas (top): redraw only the in-progress item each animation frame
   ▼  pointerup
Finish item → Command (e.g. AddElement) → Scene updated
   → draw item onto COMMITTED canvas (bottom), clear LIVE canvas
   → invoke("history_push", { monitorId, commandId })   → Global History (§5.6)
```

**Pen upper button = partial eraser while held:** if `pointerType === "pen"` and the button bit is set
in `event.buttons`, the overlay temporarily routes input to the partial eraser; on release it returns
to the previous tool.

### 5.5 Toolbar → tools
```
User taps "Yellow" on the toolbar
  → invoke("set_tool_state", { color: "#FFD600" })
  → Rust updates Shared Tool State → emit("tool-state") to all overlays
  → if items are selected in an overlay, it also applies a Recolor command to them
```

### 5.6 Global undo / redo (6 steps, all monitors)
```
Rust keeps:  history = [ {monitorId, commandId}, ... ]  (max 6, oldest dropped)
             redoStack = [...]
Undo tapped → Rust pops the last entry → emit("undo", commandId) to that monitor's overlay
            → overlay runs command.undo() and redraws its committed canvas
Redo tapped → same in reverse. Any new action clears redoStack.
```

### 5.7 Close (✕) and reopen
```
✕ tapped → Intent::CloseClicked → CLOSED:
   destroy all overlays + toolbar (all ink is discarded, memory freed), pause hooks
   → only the tray icon remains
Tray "Show toolbar" → Intent::ShowFromTray → recreate windows → PASS_THROUGH (blank screen)
Tray "Quit" → exit the process completely
```

### 5.8 Hide ink / Clear all
```
Hide ink (toolbar menu or tray) → emit("ink-visibility", false) → overlays hide their canvases
Clear all → each overlay runs ClearAll command (pushed to history, so Undo restores it)
```

### 5.9 Screenshot → clipboard
```
Menu "Screenshot" → invoke("screenshot")
  → Rust captures the screen (desktop + ink) with xcap
  → PNG → clipboard (arboard) → toolbar shows a brief "Copied" message
```

### 5.10 Text tool
```
Text tool + tap → overlay temporarily becomes focusable and shows a text box at that point
   (typing needs keyboard focus) → type → tap elsewhere / Esc
   → TextElement committed → overlay returns to no-activate, focus returns to the previous app
Double-click existing text → same text box opens with that text for editing
```

### 5.11 Selection
```
Select tool → click an item (hit-test) → selected; Shift+click adds/removes items
Drag the selection → move; drag a corner handle → resize
Color tap while selected → recolor;  delete → remove (see §9 for how delete is triggered)
Each finished move / resize / recolor / delete = one undoable command
```

### 5.12 Telemetry
```
Telemetry ON  → Sentry captures crashes/errors (Rust panics + JS errors in all WebViews)
              → usage stats: counts like "pen used", "shape used", "draw mode entered via pen"
                 are aggregated in memory and sent as one event per session — never ink, text
                 content, screenshots, or keystrokes
Telemetry OFF (tray toggle) → Sentry not initialized / shut down; nothing is sent
```

---

## 6. Data model (Ink Engine)

```ts
type Point = { x: number; y: number; p: number; t: number };   // p = pressure 0..1

type Style = { color: string; width: number };

interface BaseElement {
  id: string;
  style: Style;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };  // fast hit-testing
}

interface StrokeElement extends BaseElement {
  kind: "stroke";
  tool: "pen" | "highlighter";
  points: Point[];
}

interface ShapeElement extends BaseElement {
  kind: "shape";
  shape: "rectangle" | "square" | "circle" | "triangle" | "line" | "arrow";
  from: { x: number; y: number };
  to:   { x: number; y: number };
  filled: boolean;
}

interface TextElement extends BaseElement {
  kind: "text";
  text: string;
  at: { x: number; y: number };
  fontSize: number;
}

type Element = StrokeElement | ShapeElement | TextElement;

interface Scene { elements: Map<string, Element>; order: string[] }  // order = z-order

interface Command { id: string; do(scene: Scene): void; undo(scene: Scene): void }
// AddElement · RemoveElements · SplitStrokes (partial eraser) · MoveElements
// ResizeElements · RecolorElements · EditText · ClearAll
```

Laser trails are **not** elements: they live only on the live canvas, fade over 2 seconds,
and are never in undo history.

**Shared Tool State (Rust ↔ all windows)**

```ts
interface ToolState {
  tool: "pen" | "highlighter" | "eraser" | "laser" | "shape" | "select" | "text";
  shape: ShapeElement["shape"];
  color: string;
  filled: boolean;
  widths:  Record<"pen" | "highlighter" | "eraser" | "shape", number>;     // per tool
  presets: Record<"pen" | "highlighter" | "eraser" | "shape", [number, number, number]>;
  pressureEnabled: boolean;
  smoothing: number;   // 0..1
  inkVisible: boolean;
}
```

---

## 7. Project structure

```
digipen/
├─ REQUIREMENTS.md · PLAN.md · README.md
├─ package.json · pnpm-workspace.yaml
├─ .github/workflows/windows.yml          # CI (§10)
├─ packages/
│  └─ ink-engine/                         # pure TypeScript, no Tauri imports
│     ├─ src/
│     │  ├─ scene.ts  commands.ts  history.ts  hittest.ts  geometry.ts
│     │  ├─ smoothing.ts                  # perfect-freehand wrapper
│     │  ├─ tools/  pen.ts highlighter.ts eraser.ts laser.ts shape.ts select.ts text.ts
│     │  └─ render/ Renderer.ts (interface)  Canvas2DRenderer.ts
│     └─ tests/                           # Vitest
└─ apps/
   └─ desktop/
      ├─ overlay.html  toolbar.html
      ├─ src/
      │  ├─ overlay/   OverlayApp.tsx  useInkEngine.ts  TextEditor.tsx  SelectionHandles.tsx
      │  ├─ toolbar/   ToolbarApp.tsx  ColorBar.tsx  MoreColors.tsx  ShapesMenu.tsx
      │  │             MainMenu.tsx  WidthControl.tsx
      │  └─ shared/    ipc.ts (typed invoke/listen)  types.ts  telemetry.ts
      └─ src-tauri/
         ├─ tauri.conf.json  capabilities/
         └─ src/
            ├─ main.rs  lib.rs
            ├─ mode.rs            # pure state machine + tests
            ├─ hooks.rs           # mouse + keyboard LL hooks thread
            ├─ windows_mgr.rs     # overlays, toolbar, window styles
            ├─ tool_state.rs  history.rs
            ├─ tray.rs  settings.rs
            ├─ screenshot.rs  telemetry.rs
            └─ commands.rs        # all #[tauri::command] functions
```

---

## 8. Build order (one feature at a time — you review after each)

| # | Feature | You can test |
|---|---|---|
| 0 | **Project scaffold + CI** | GitHub Actions produces a Windows installer you can download and run (empty app with tray "Quit") |
| 1 | **Overlays on every monitor** | Transparent windows cover both displays; a test line is visible; desktop clicks pass through |
| 2 | **Mode controller + Ctrl+Shift+D / Esc** | Ctrl+Shift+D blocks clicks (draw mode), Esc releases them |
| 3 | **Toolbar window** | Toolbar fades in at top of the active monitor in draw mode, fades out in pass-through; ✕ closes to tray, tray reopens |
| 4 | **Pen drawing** | Smooth pressure-sensitive ink with the XP-Pen and mouse, 5 colors + More (20 + picker), width slider + 3 presets |
| 5 | **Pen auto-draw** | Pen hover → draw mode; touch the mouse/touchpad → pass-through |
| 6 | **Alt hold-to-draw** | Hold Alt and draw with the mouse; Alt+Tab still works |
| 7 | **Undo / redo** | 6 steps across both monitors |
| 8 | **Eraser (stroke + partial) + pen upper button** | Both eraser modes; holding the upper pen button erases partially |
| 9 | **Highlighter** | Translucent marker without dark overlaps |
| 10 | **Shapes** | Rectangle, square, circle/oval, triangle, line, arrow; filled/outline; Shift constraints |
| 11 | **Laser pointer** | Trail that fades after 2 seconds |
| 12 | **Selection** | Click, Shift+click, move, resize, delete, recolor |
| 13 | **Text tool** | Type text in a simple font; double-click to edit |
| 14 | **Hide ink, Clear all, Screenshot** | Hide/show ink; clear (undoable); screenshot copied to clipboard |
| 15 | **Tray menu complete + settings** | Show/hide toolbar, hide ink, clear all, pressure on/off, smoothing level, autostart, telemetry, quit; settings remembered |
| 16 | **Autostart + installer polish** | DigiPen starts with Windows after install |
| 17 | **Sentry telemetry** | Crashes and usage stats appear in Sentry; turning it off stops all sending |
| 18 | **Performance pass** | Latency, RAM, and CPU measured and tuned on your laptop |

Each feature is committed separately; GitHub Actions builds an installer for every push so you can test
without compiling anything yourself.

---

## 9. Decisions still needed

These come up in the build steps above and are not settled by the requirements. I will ask before
building the related feature:

1. **Eraser mode on the toolbar (step 8):** how does the user choose stroke vs partial eraser from the
   toolbar eraser button?
2. **Deleting a selection (step 12):** Delete key, a delete button that appears while something is
   selected, or both?
3. **Partial eraser on shapes and text (step 8):** erase the whole shape/text, or only strokes are
   partially erasable?
4. **Screenshot (step 14):** only the monitor you're on, or all monitors? Toolbar included or not?
5. **Text size (step 13):** one fixed size, or does the width control set the text size?

---

## 10. CI (GitHub Actions)

**File:** `.github/workflows/windows.yml` — runs on every push to the working branch.

```
runs-on: windows-latest
steps:
  1. checkout
  2. setup Node LTS + pnpm (with cache)
  3. setup Rust stable (with cargo cache)
  4. pnpm install
  5. checks:  eslint · tsc --noEmit · vitest
              cargo fmt --check · cargo clippy -D warnings · cargo test
  6. pnpm tauri build   → NSIS installer (DigiPen_x.y.z_x64-setup.exe)
  7. upload installer as a workflow artifact (download it from the Actions run page)
```

Notes:
- Private repos get 2,000 free Actions minutes per month; Windows runners count double
  (≈1,000 Windows minutes). One build is roughly 10–15 minutes with caching.
- The installer is unsigned, so Windows SmartScreen shows "unknown publisher" (accepted for v1).
- The Sentry DSN is stored as a GitHub Actions secret, not in the code.

---

## 11. What to install on your Windows laptop

| # | Install | Notes |
|---|---|---|
| 1 | **Git for Windows** | git-scm.com |
| 2 | **Node.js LTS** | nodejs.org |
| 3 | **pnpm** | In PowerShell: `corepack enable` then `corepack prepare pnpm@latest --activate` |
| 4 | **Visual Studio 2022 Build Tools** | Choose the **"Desktop development with C++"** workload (MSVC + Windows SDK) |
| 5 | **Rust** | rustup.rs → default **MSVC** toolchain |
| 6 | **WebView2 Runtime** | Already included in Windows 10/11 (install only if missing) |
| 7 | **VS Code** + extensions: rust-analyzer, Tauri, ESLint, Tailwind CSS IntelliSense | Editor |
| 8 | **Claude Code** | For running and testing locally with Claude |
| 9 | **XP-Pen driver** | In the driver settings, keep **Windows Ink** enabled (needed for pressure and pen detection); set the upper pen button to the default/pen-button behavior rather than a keyboard shortcut |
| 10 | **Sentry account** (free) | Create a project to get the DSN (needed at step 17) |

**First run after cloning:**
```powershell
git clone https://github.com/gargieesingh/digipen.git
cd digipen
pnpm install
pnpm tauri dev        # runs DigiPen in development mode
```
