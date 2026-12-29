<img align="left" src="docs/demos/digipen.webp" width="68" alt="">

# DigiPen

Draw on a PDF, explain a slide or point at a video without changing the original.

**[Download for Windows (.exe)](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_x64-setup.exe)** &nbsp; · &nbsp; **Linux preview** &nbsp; [AppImage](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_amd64.AppImage) · [Ubuntu / Debian](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_amd64.deb) · [Fedora / RPM](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen-1.1.0-1.x86_64.rpm)

v1.1.0 · 64-bit Intel / AMD · [Latest release and checksums](https://github.com/gargieesingh/digipen/releases/latest) · [Linux setup](LINUX_SUPPORT.md)

![Circle a seed in red, open the palette and underline the seedling in indigo](docs/demos/pen.svg)

## Getting started

**Windows** · Run the installer, launch DigiPen and press **Ctrl + Shift + D**. Hold **Alt** to draw with a mouse. Release it to use the app underneath. With a supported tablet, bring the pen close to draw and move the mouse to return to your desktop.

**Linux** · Use a composited X11 desktop for the full toolbar preview. KDE and Sway with Layer Shell support [manual Wayland drawing](LINUX_SUPPORT.md#manual-wayland-drawing). GNOME Wayland has a [separate experimental extension](integrations/gnome/README.md). Tablet testing is still in progress.

## DigiPen in action

Hover or click the colour swatch to change ink. The size dot opens five widths. Drag the dotted handle to move the toolbar, or use the chevron to tuck it away. Click the pen to bring it back.

![Open the size picker, minimize to the pen button and restore](docs/demos/toolbar.svg)

### Point without leaving ink

Use the laser to trace a path while you explain it. The trail fades when you lift the pen and leaves your undo history alone.

![A glowing laser traces the last step and fades](docs/demos/laser.svg)

### Connect ideas

Open Shapes and choose an arrow. Attach its ends to shapes so it follows them when you move or resize them. Choose outline, solid fill or pencil shading for closed shapes.

![The Shapes menu opens and arrows connect the three stages](docs/demos/shapes.svg)

### Make room for your notes

Use the panel button to dock on the right. Highlight a phrase, then switch to Text to add a question or a reminder.

![The toolbar docks on the right as a lesson is highlighted and annotated](docs/demos/dock.svg)

*These animated examples use captures of the Windows and X11 toolbar with scripted annotations.*

<details>
<summary>Shortcuts, editing and multiple displays</summary>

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

Use Select to move, resize or recolour annotations. The eraser removes whole strokes or objects. Undo covers the last 25 edits. On Windows and X11 the toolbar opens on the cursor display. Drawing strokes can cross extended displays.

</details>

### Updates

Windows and X11 check for signed updates after launch and daily while running. Choose **Update DigiPen** in the tray to check manually. Finish your notes before restarting because the overlay clears on restart.

On v1.0.0 or a build without an update key, install the latest release manually once. The Wayland launcher and GNOME extension require manual updates. [Update guide](docs/updates.md)

<details>
<summary>How it works, architecture and development</summary>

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

## Development

Use Node.js 22.x and pnpm 10.28.0. You can run the shared drawing tests without a native desktop build.

```sh
pnpm install --frozen-lockfile
pnpm --filter @digipen/ink-engine test
```

To run the desktop application, install the [native prerequisites](CONTRIBUTING.md#desktop-application) and run `pnpm dev` from the repository root. The [contributor guide](CONTRIBUTING.md) covers Rust tests, frontend checks and manual testing.

[PLAN.md](PLAN.md) and [REQUIREMENTS.md](REQUIREMENTS.md) are historical references. For current behavior, consult the source, tests and platform guides.

</details>

## Contributing

You can help by testing a tablet, reproducing an issue, improving the guides or contributing code. Start with the [contributor guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md).

- [Report a bug or request a feature](https://github.com/gargieesingh/digipen/issues/new/choose). Include your build and desktop session for bug reports.
- [Report a security concern privately](SECURITY.md).
- [Read the coding agent instructions](AGENTS.md) if you use an AI assistant.

## License

DigiPen is licensed under the [MIT License](LICENSE).
