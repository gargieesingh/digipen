![DigiPen running on the Windows desktop](docs/diagrams/laser-pen.png)

# DigiPen

[Downloads](#downloads) · [Getting started](#getting-started) · [Linux support](LINUX_SUPPORT.md) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

**Draw over your desktop without leaving the app you’re using.**

DigiPen is an on-screen annotation tool for teaching, studying, presenting, reviewing designs and explaining ideas. It places a transparent drawing layer above your applications, so you can annotate a document, browser, slide, video or desktop without changing its contents or switching to a separate whiteboard.

On Windows, DigiPen automatically switches between drawing and normal desktop interaction. Bring a supported pen near its tablet or display to start drawing; use a mouse or touchpad to return to the underlying application while your annotations remain visible.

## Downloads

**[DigiPen 1.0.0 installers and checksums](https://github.com/gargieesingh/digipen/releases/tag/v1.0.0)** · [All releases](https://github.com/gargieesingh/digipen/releases)

Select an asset under **Assets**. If the repository is private, sign in with an account that has access.

| Desktop | Download | What to expect |
| --- | --- | --- |
| Windows | Setup .exe | Full toolbar and automatic switching on supported pen drivers |
| Linux X11 (preview) | .deb, .rpm or .AppImage | Full toolbar on composited x86-64 desktops. Physical tablet validation is pending |
| Linux Wayland (preview) | Same Linux build with [extra dependencies](LINUX_SUPPORT.md#manual-wayland-drawing) | Manual drawing on layer-shell desktops. Current source builds also offer [shared ink](LINUX_SUPPORT.md#shared-ink-trial). No automatic switching |
| GNOME Wayland | [Separate Shell trial](integrations/gnome/README.md) | Manual multi-monitor drawing, shapes, selection, text and laser. Separate build and test account required. Tablet support needs hardware validation |

See [Linux installation and troubleshooting](LINUX_SUPPORT.md). Flatpak, Snap and Arch builds are for testing only. There are no store listings.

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

This table describes the Windows app on the current branch. Released builds and Linux previews can differ. See [Downloads](#downloads) for platform details.

| Tool | What it does |
|---|---|
| Pen | Freehand writing with smooth, pressure-sensitive strokes on supported devices. |
| Highlighter | Translucent ink for highlighting content. |
| Colors and sizes | Hover or click the current color or size to open the palette or five size presets. |
| Text | Place and edit text anywhere on the screen. |
| Select | Select, move, resize, recolor and delete annotations. |
| Shapes | Cloud, rectangle/square, circle/ellipse, triangle, diamond, line and arrow. Closed shapes have natural pencil-like outlines. |
| Outline, Fill and Sketch | Hollow shapes, solid-color fills or fine diagonal pencil hatching clipped to the shape. |
| Connected arrows | Attach endpoints to nearby shapes; connections follow shapes when moved or resized. |
| Laser pointer | A temporary white-core, red-rimmed trail that remains visible during writing and fades together after lifting the pen. |
| Stroke eraser | Remove whole strokes or objects. |
| Undo and Clear All | Undo up to 25 recent edits or clear annotations. |
| Automatic input switching | Switch between pen drawing and normal mouse/touchpad interaction. |
| Multi-monitor support | The toolbar opens on the cursor display on Windows and X11. Pen, highlighter, eraser and laser strokes can cross extended displays. |

### Shapes and sketching

Hover over Shapes to preview the options or click to keep them open. On the vertical toolbar the paint bucket and pencil control fill and sketch. Use the square tool to draw a rectangle as well; hold Shift while dragging to constrain supported shapes. Sketch generates pencil-like shading instead of a solid color. Connected arrows attach to a shape outline and update their endpoints when shapes move or resize.

## Getting started

For Linux, follow the [Linux setup guide](LINUX_SUPPORT.md). On Windows, start here.

1. Download the Windows `.exe` from [Releases](https://github.com/gargieesingh/digipen/releases).
2. Run the installer.
3. Launch DigiPen; it remains available in the notification area (system tray).
4. Bring your supported pen into range, hold Alt to draw with a mouse, or press Ctrl+Shift+D.

No development toolchain is needed to use the built installer. Use the SHA256SUMS file from the same release to check the download.

### Updates

**Already using 1.0.0?** Download and install the first updater-enabled release manually. Older builds cannot add a new tray command by themselves.

In a configured release, the Windows and X11 tray app checks for updates shortly after launch and daily while running. It downloads a signed installer in the background and asks before installation. Finish your work first because restarting clears the current annotations.

Choose **Update DigiPen** from the system tray to retry or install later. If the updater is unavailable, it offers to open the official releases page. Private releases require a signed-in browser with access. The separate Wayland launcher and GNOME extension still require manual updates. See the [update guide](docs/updates.md) for setup and testing.

## Windows controls

| Action | Control |
|---|---|
| Start drawing | Pen proximity/contact, hold Alt, or Ctrl+Shift+D |
| Return to desktop | Mouse/touchpad after pen drawing, release Alt, or Esc |
| Dock toolbar (Windows and X11) | Use the panel icon next to Minimize to switch between the top and right edge. DigiPen remembers the edge. Drag the dotted handle to move the bar within the active display. |
| Minimize / restore | Press the chevron to slide the tools into the pen button at the left or top end. Press the pen button to restore the toolbar in place. |
| Choose size | Hover or click the size dot, then pick a width |
| Choose color | Hover or click the current color, then pick a swatch |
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

DigiPen has three main layers: a native Windows or X11 host, a WebView-based interface, and a reusable TypeScript ink engine. The native host manages system-level behavior; the frontend handles gestures and controls; the engine turns gestures into shapes, ink and other scene elements.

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

Ordinary annotations live in the session's in-memory scene. The laser is a separate, temporary rendering path, not an undoable permanent drawing. Settings persist between launches; drawings do not. In current source builds, usage and crash reporting are off by default. The toolbar still has Clear All.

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
│       ├── platform/       # Platform integration
│       ├── mode.rs         # Mode state machine
│       └── windows_mgr.rs  # Overlay and toolbar lifecycle
├── packages/ink-engine/    # Geometry, ink, editor and rendering
├── integrations/gnome/     # Experimental GNOME Shell extension
├── .github/ci/             # Dependency-aware test selection
├── .github/workflows/      # CI and desktop packaging
├── PLAN.md                 # Original implementation plan
└── REQUIREMENTS.md         # Original project requirements
```

The diagrams above are editable Mermaid code within this README.

## Contributing

You can help by testing a tablet, reproducing an issue, improving the guides or contributing code. Start with the [contributor guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md).

- [Report a bug or request a feature](https://github.com/gargieesingh/digipen/issues/new/choose). Include your build and desktop session for bug reports.
- [Report a security concern privately](SECURITY.md).
- [Read the coding agent instructions](AGENTS.md) if you use an AI assistant.

## Development

Use Node.js 22.x and pnpm 10.28.0. You can run the shared drawing tests without a native desktop build.

```sh
pnpm install --frozen-lockfile
pnpm --filter @digipen/ink-engine test
```

To run the desktop application, install the [native prerequisites](CONTRIBUTING.md#desktop-application) and run `pnpm dev` from the repository root. The [contributor guide](CONTRIBUTING.md) covers Rust tests, frontend checks and manual testing.

[PLAN.md](PLAN.md) and [REQUIREMENTS.md](REQUIREMENTS.md) are historical references. For current behavior, consult the source, tests and platform guides.

## License

DigiPen is licensed under the [MIT License](LICENSE).
