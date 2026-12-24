# DigiPen

**Draw directly on your Windows desktop — without leaving the app you're using.**

DigiPen is an on-screen annotation tool for teaching, studying, presenting, reviewing designs and explaining ideas. It places a transparent drawing layer above your applications, so you can annotate a document, browser, slide, video or desktop without changing its contents or switching to a separate whiteboard.

Designed for digital pens, DigiPen automatically switches between drawing and normal desktop interaction. Bring a supported pen near its tablet or display to start drawing; use a mouse or touchpad to return to the underlying application while your annotations remain visible.

[Windows builds](https://github.com/gargieesingh/digipen/actions) · [Source code](https://github.com/gargieesingh/digipen)

## DigiPen in action

![DigiPen annotating directly over the desktop](docs/diagrams/desktop-demo.png)

![Floating annotation toolbar](docs/diagrams/toolbar.png)

**Shape tools and sketch control**

![Shape palette with outline, sketch and shape icons](docs/diagrams/shape-tools.png)

**Outline, solid fill and pencil-style sketch fill**

![Circle, cloud and diamond shapes with solid and sketched fills](docs/diagrams/shape-styles.png)

**Laser pointer**

![Temporary glowing laser writing on the Windows desktop](docs/diagrams/laser-pen.png)

**Text annotations**

![Editable text on the desktop](docs/diagrams/text-tool.png)

## Features

| Tool | What it does |
|---|---|
| Pen | Freehand writing with smooth, pressure-sensitive strokes on supported devices. |
| Highlighter | Translucent ink for highlighting content. |
| Colors and sizes | Horizontal color strip and five size presets in the toolbar. |
| Text | Place and edit text anywhere on the screen. |
| Select | Select, move, resize, recolor and delete annotations. |
| Shapes | Cloud, rectangle/square, circle/ellipse, triangle, diamond, line and arrow. Closed shapes have natural pencil-like outlines. |
| Outline, Fill and Sketch | Hollow shapes, solid-color fills or fine diagonal pencil hatching clipped to the shape. |
| Connected arrows | Attach endpoints to nearby shapes; connections follow shapes when moved or resized. |
| Laser pointer | A temporary white-core, red-rimmed trail that remains visible during writing and fades together after lifting the pen. |
| Stroke eraser | Remove whole strokes or objects. |
| Undo and Clear All | Reverse recent edits or clear annotations. |
| Automatic input switching | Switch between pen drawing and normal mouse/touchpad interaction. |
| Multi-monitor support | Transparent drawing overlays across displays and a floating toolbar. |

### Shapes and sketching

The compact shape panel places Outline/Fill and Sketch beside the shape icons. Use the square tool to draw a rectangle as well; hold Shift while dragging to constrain supported shapes. Sketch generates pencil-like shading instead of a solid color. Connected arrows attach to a shape outline and update their endpoints when shapes move or resize.

## Getting started

1. Open the [Windows build workflow](https://github.com/gargieesingh/digipen/actions/workflows/windows.yml) under GitHub Actions.
2. Select the latest successful run and download the Windows installer artifact.
3. Extract the ZIP and run the setup executable.
4. Launch DigiPen; it remains available in the notification area (system tray).
5. Bring your supported pen into range, hold Alt to draw with a mouse, or press Ctrl+Shift+D.

No development toolchain is needed to use the built installer. To update, download and run a newer build. Artifacts have limited retention and may require repository access.

## Controls

| Action | Control |
|---|---|
| Start drawing | Pen proximity/contact, hold Alt, or Ctrl+Shift+D |
| Return to desktop | Mouse/touchpad after pen drawing, release Alt, or Esc |
| Choose size | Five dots at the toolbar's left |
| Choose color | Color swatches and left/right arrows |
| Constrain a shape | Hold Shift while dragging |
| Undo | Toolbar undo button |
| Delete selected content | Delete / Backspace |
| Clear annotations | Trash button |
| Close session | Toolbar X; DigiPen stays available in the tray |

The toolbar and shape panel are protected from drawing gestures so a pen can select tools instead of drawing over them. Automatic switching depends on Windows and the device driver reporting pen activity correctly; the shortcut remains a fallback.

## How it works

- The desktop and running applications remain unchanged.
- Transparent always-on-top overlays display ink above the desktop. A separate floating toolbar controls the tools.
- The background native input monitor observes pen, mouse and keyboard activity even when the overlay is click-through.
- In drawing mode the overlay accepts gestures. In pass-through mode it permits interaction with the apps underneath without clearing ink.
- Closing the session removes its windows and drawings, but leaves the tray process available.

### Drawing mode lifecycle

![Drawing mode lifecycle](docs/diagrams/drawing-mode.svg)

Mode transitions can wait until an active stroke or drag finishes instead of abruptly interrupting it.

## System architecture

DigiPen is a local desktop application. It has three main layers: a native Windows host, a WebView-based interface, and a reusable TypeScript ink engine. The native host manages system-level behavior; the frontend handles gestures and controls; the engine turns gestures into shapes, ink and other scene elements.

![DigiPen system architecture](docs/diagrams/architecture.svg)

### Layer responsibilities

| Layer | Responsibility | Source |
|---|---|---|
| Input monitor | Detect device activity; filter pen-generated compatibility mouse events; WebView pen recognition adds another signal. | [input/](apps/desktop/src-tauri/src/input) |
| Mode controller | Serialize input intents and determine drawing/pass-through/closed state. | [mode.rs](apps/desktop/src-tauri/src/mode.rs), [mode_runtime.rs](apps/desktop/src-tauri/src/mode_runtime.rs) |
| Window manager | Manage windows, placement, DPI, toolbar regions and click-through. | [windows_mgr.rs](apps/desktop/src-tauri/src/windows_mgr.rs), [platform/](apps/desktop/src-tauri/src/platform) |
| App services | Coordinate tool state, undo history, selection, preferences and the tray. | [Native source](apps/desktop/src-tauri/src) |
| WebViews | Handle toolbar controls, pointer events and text input; synchronize through Tauri commands/events. | [Frontend](apps/desktop/src) |
| Ink engine | Handle gestures, scene elements, smoothing, geometry, transforms and rendering. | [ink-engine](packages/ink-engine) |

## Data flow: from the pen to the screen

Live pointer samples are handled by the overlay and ink engine; the native host controls the system mode and coordinates shared application state.

![Data flow from pen to screen](docs/diagrams/data-flow.svg)

### Inside the ink engine

| Module | Responsibility |
|---|---|
| editor.ts | Coordinates pen, shape, text, selection, eraser and laser gestures. |
| scene.ts, changes.ts | Committed drawing elements and undoable changes. |
| smoothing.ts | Smooths sampled points using pen pressure. |
| shapes.ts, pencil.ts | Generates shape geometry and natural pencil contours. |
| sketch.ts | Generates diagonal hatch shading clipped to closed shapes. |
| geometry.ts, transform.ts | Geometry, selection, transformations and shape connections. |
| erase.ts | Identifies elements intersected by eraser gestures. |
| laser.ts | Tracks transient ink, with fading after writing ends. |
| render.ts | Renders the scene and temporary ink to Canvas 2D. |

Ordinary annotations live in the session's in-memory scene. The laser is a separate, temporary rendering path, not an undoable permanent drawing. Settings persist between launches; drawings do not. Usage and crash reporting can be controlled through tray settings.

## Technology stack

| Technology | Purpose |
|---|---|
| Rust + Tauri 2 | Native Windows process, global input, transparent windows, IPC. |
| React + TypeScript | Toolbar and overlay user interfaces. |
| Canvas 2D | Real-time rendering of ink and scene elements. |
| Vite + pnpm | Frontend tooling and monorepo package management. |
| Vitest + Rust tests | Ink engine, frontend logic, native mode and window/input regressions. |
| GitHub Actions | Automated checks and Windows installer packaging. |

## Project structure

```text
DigiPen/
├── apps/desktop/
│   ├── src/
│   │   ├── overlay/        # Drawing interface and pointer handling
│   │   ├── toolbar/        # Floating tools and shape panel
│   │   └── shared/         # Shared frontend state and IPC
│   └── src-tauri/src/      # Native Rust application
│       ├── input/          # Global input monitoring
│       ├── platform/       # Windows-specific integration
│       ├── mode.rs         # Mode state machine
│       └── windows_mgr.rs  # Overlay and toolbar lifecycle
├── packages/ink-engine/    # Geometry, ink, editor and rendering
├── .github/workflows/      # CI and Windows packaging
├── PLAN.md                 # Original implementation plan
└── REQUIREMENTS.md         # Original project requirements
```

The editable Mermaid diagram sources are in [docs/diagrams/README.md](docs/diagrams/README.md).

## Development

See the [development prerequisites](PLAN.md#11-what-to-install-on-your-windows-laptop) before building locally.

```powershell
pnpm install
pnpm dev     # Run DigiPen in development mode
pnpm test    # TypeScript tests
pnpm lint    # Lint the codebase
pnpm build   # Build Windows installer
```

Native Rust tests:

```powershell
cd apps/desktop/src-tauri
cargo test
```

The architecture above describes the current implementation. [PLAN.md](PLAN.md) and [REQUIREMENTS.md](REQUIREMENTS.md) are historical design references; older entries may describe features that have since changed.
