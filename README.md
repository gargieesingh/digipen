![DigiPen running on the Windows desktop](docs/diagrams/laser-pen.png)

# DigiPen

**Draw directly on your Windows desktop without leaving the app you're using.**

DigiPen is an on-screen annotation tool for teaching, studying, presenting, reviewing designs and explaining ideas. It places a transparent drawing layer above your applications, so you can annotate a document, browser, slide, video or desktop without changing its contents or switching to a separate whiteboard.

Designed for digital pens, DigiPen automatically switches between drawing and normal desktop interaction. Bring a supported pen near its tablet or display to start drawing; use a mouse or touchpad to return to the underlying application while your annotations remain visible.

**[Download DigiPen for Windows (.exe installer ZIP)](https://github.com/gargieesingh/digipen/actions/runs/51905987099/artifacts/17896250590)**

**[Download Linux X11 preview (.deb, .rpm and AppImage ZIP)](https://github.com/gargieesingh/digipen/actions/runs/51905987047/artifacts/17896228273)**

Linux requires a composited X11 desktop on x86-64. Read the [installation and safety guide](LINUX_SUPPORT.md) first. Native Wayland and XWayland are unsupported.

These builds are from `df3ec71`. Actions downloads require repository access and expire. For fresh installers run [Windows build](https://github.com/gargieesingh/digipen/actions/workflows/windows.yml) or [Linux native checks](https://github.com/gargieesingh/digipen/actions/workflows/linux.yml) manually. See the [release checklist](docs/releases.md).

## DigiPen in action

![Floating annotation toolbar](docs/diagrams/toolbar.png)

**Shape tools and sketch control**

![Shape palette with outline, sketch and shape icons](docs/diagrams/shape-tools.png)

**Outline, solid fill and pencil-style sketch fill**

![Circle, cloud and diamond shapes with solid and sketched fills](docs/diagrams/shape-styles.png)

**Laser pointer**

![Temporary glowing laser writing on the Windows desktop](docs/diagrams/desktop-demo.png)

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

1. Use the download link above to get the Windows installer ZIP. For newer builds, open the [Windows build workflow](https://github.com/gargieesingh/digipen/actions/workflows/windows.yml) and select a successful manual installer run.
2. Extract the ZIP and run the setup executable.
3. Launch DigiPen; it remains available in the notification area (system tray).
4. Bring your supported pen into range, hold Alt to draw with a mouse, or press Ctrl+Shift+D.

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

| Part | Where | What it does |
|---|---|---|
| Input monitor | [`input/`](apps/desktop/src-tauri/src/input) | Detects pen, mouse and keyboard activity even when the overlay is click-through. Filters pen-generated compatibility mouse events. |
| Mode controller | [`mode.rs`](apps/desktop/src-tauri/src/mode.rs), [`mode_runtime.rs`](apps/desktop/src-tauri/src/mode_runtime.rs) | Switches between drawing and normal desktop interaction. Keeps ink visible in pass-through mode. |
| Window manager | [`windows_mgr.rs`](apps/desktop/src-tauri/src/windows_mgr.rs), [`platform/`](apps/desktop/src-tauri/src/platform) | Manages transparent overlays, toolbar placement, display scaling and input hit testing. |
| Toolbar and overlay | [`toolbar/`](apps/desktop/src/toolbar), [`overlay/`](apps/desktop/src/overlay) | Presents drawing tools, handles pen gestures and synchronizes application state with the native host. |
| Ink engine | [`packages/ink-engine/`](packages/ink-engine) | Turns gestures into strokes, shapes, text and laser trails. Handles selection, connected arrows, erasing, undo and Canvas rendering. |
| App services | [`apps/desktop/src-tauri/src/`](apps/desktop/src-tauri/src) | Coordinates tool state, the tray, preferences and the drawing session. |

## System architecture

DigiPen has three main layers: a native Windows host, a WebView-based interface, and a reusable TypeScript ink engine. The native host manages system-level behavior; the frontend handles gestures and controls; the engine turns gestures into shapes, ink and other scene elements.

```mermaid
---
config:
  look: classic
  theme: neutral
  themeVariables:
    fontFamily: 'Segoe Print, Comic Sans MS, cursive'
    primaryColor: '#ffffff'
    primaryTextColor: '#151515'
    primaryBorderColor: '#949494'
    lineColor: '#949494'
---
flowchart TB
    U([Pen / mouse / keyboard]) --> I
    subgraph Native["Native host · Rust + Tauri"]
        I[Input monitor] --> M[Mode controller]
        M --> W[Window manager]
        A[App state and tray]
    end
    subgraph UI["Frontend · React + TypeScript"]
        T[Toolbar] <-->|Tauri IPC| A
        W --> O[Transparent overlay]
        A <-->|Tauri IPC| O
    end
    subgraph Engine["Shared ink engine"]
        E[Editor and geometry] --> S[Scene and undo history]
        E --> L[Temporary laser trail]
        S --> C[Canvas renderer]
        L --> C
    end
    O -->|Pointer samples| E
    C --> D([Annotated desktop])
    classDef default fill:#ffffff,stroke:#949494,color:#151515,stroke-width:1.5px;
```

## Data flow: from the pen to the screen

Live pointer samples are handled by the overlay and ink engine; the native host controls the system mode and coordinates shared application state.

```mermaid
---
config:
  look: classic
  theme: neutral
  themeVariables:
    fontFamily: 'Segoe Print, Comic Sans MS, cursive'
    primaryColor: '#ffffff'
    primaryTextColor: '#151515'
    primaryBorderColor: '#949494'
    lineColor: '#949494'
---
flowchart TB
    P([Pen in range]) --> N[Native host opens drawing mode]
    N --> O[Overlay receives position and pressure]
    O --> E[Ink engine processes gesture]
    E --> R{Selected tool}
    R -->|Drawing tool| S[Live ink and scene changes]
    R -->|Laser| L[Temporary glowing trail]
    S --> C[Canvas draws over desktop]
    L --> C
    S -->|Pen lifted| K[Commit change to scene]
    L -->|Pen lifted| F[Fade entire laser trail]
    C --> M[Mouse or touchpad activity]
    M --> H[Hide toolbar and allow clicks through]
    H --> V[Existing annotations stay visible]
    V -->|Pen returns| P
    classDef default fill:#ffffff,stroke:#949494,color:#151515,stroke-width:1.5px;
```

Ordinary annotations live in the session's in-memory scene. The laser is a separate, temporary rendering path, not an undoable permanent drawing. Settings persist between launches; drawings do not. Usage and crash reporting can be controlled through tray settings.

## Technology stack

![Rust, Tauri, React, TypeScript, Vite, pnpm, Vitest and GitHub Actions](https://skillicons.dev/icons?i=rust,tauri,react,ts,vite,pnpm,vitest,githubactions&theme=dark&perline=8)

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

The diagrams above are editable Mermaid code within this README.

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
