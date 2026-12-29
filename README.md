<div align="center">

<img src="docs/demos/digipen.webp" width="84" alt="">

# DigiPen

### Draw on whatever’s on your screen.

Circle a detail in a PDF, highlight a slide or sketch over a paused video.<br>
Your marks sit on top. The original stays untouched.

**[Download for Windows](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_x64-setup.exe)** &nbsp; · &nbsp; **[Download for Linux](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_amd64.AppImage)** &nbsp; · &nbsp; **[Other installers](#downloads)**

A free, open-source screen annotation tool for Windows and Linux.

<br>

<img src="docs/demos/document.gif" width="100%" alt="In Acrobat on Windows, the pen circles Cape Lookout and underlines the distance. The highlighter marks a line in yellow.">

</div>

<br>

**Try it on a PDF.** Circle a heading with the pen, then switch to the highlighter and drag across a line. Hover over the colour square to change ink.

On Windows, move your mouse to use the document underneath. Bring a supported pen back into range to keep drawing.

<br><br>

<img align="right" width="54%" hspace="16" src="docs/demos/traffic.gif" alt="The laser follows a rise in daily sessions, circles the peak and fades.">

### Show where the numbers changed

Trace a spike with the laser while you explain it. Lift your pen and the trail fades, leaving your earlier notes in place.

<br clear="both"><br><br>

<img align="left" width="54%" hspace="16" src="docs/demos/review.gif" alt="An arrow points to the margin setting in DigiPen’s toolbar code.">

### Point to the line you’re discussing

Open Shapes and drag an arrow to the line of code you want to discuss. Undo removes the arrow without changing the file.

<br clear="both"><br><br>

<img align="right" width="54%" hspace="16" src="docs/demos/geometry.gif" alt="A geometry lesson uses Sketch for a square, Fill for a solid circle and Sketch for a triangle.">

### Teach with shapes

How many straight sides does a circle have? Draw it between a square and a triangle so your class can compare.

Choose **Sketch** for pencil shading or **Fill** for solid colour. The Shapes button shows the last shape you picked.

<br clear="both"><br><br>

<img align="left" width="54%" hspace="16" src="docs/demos/desktop.gif" alt="The toolbar folds into a pen button, reopens and docks on the right edge of the Windows desktop.">

### Move the tools out of the way

Click the chevron to fold the toolbar into one button. Click the pen to bring it back.

Dock it on the right or drag the dotted handle to move it anywhere on the screen.

<br clear="both"><br>

## Downloads

| Your computer | Download | First step |
| --- | --- | --- |
| Windows | [Windows installer](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_x64-setup.exe) | Run the installer and open DigiPen. |
| Ubuntu, Linux Mint or Debian | [DEB package](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_amd64.deb) | Open the file in your software installer. |
| Fedora | [RPM package](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen-1.1.0-1.x86_64.rpm) | Open the file in your software installer. |
| Other Linux distributions | [AppImage](https://github.com/gargieesingh/digipen/releases/download/v1.1.0/DigiPen_1.1.0_amd64.AppImage) | In file properties, allow the file to run as a program, then double-click it. |

These downloads are for 64-bit Intel and AMD computers. [Latest release and checksums](https://github.com/gargieesingh/digipen/releases/latest)

## Getting started

**Windows** · Press **Ctrl + Shift + D** to start drawing. To draw with a mouse, hold **Alt** while dragging. Release **Alt** to click or scroll normally. DigiPen stays available in the system tray.

**Linux** · Open DigiPen from your apps or run the AppImage. If you see a **Draw** button, click it to start and **Stop** to return to your desktop. Some Linux desktops have fewer tools or need extra setup. If the toolbar doesn’t appear, follow the [Linux guide](LINUX_SUPPORT.md).

**Your first mark** · Choose the pen or highlighter. Hover over the colour square to pick a colour and the size dot to pick a width. Choose **Text** to type a note.

<details>
<summary>Which Linux desktops work?</summary>

Linux Mint Cinnamon with X11 is the recommended starting point for the full toolbar. On supported Wayland desktops, you start and stop drawing manually. [GNOME on Wayland](integrations/gnome/README.md) needs a separate experimental extension. [Check your setup](LINUX_SUPPORT.md).

</details>

<details>
<summary>Windows controls and shortcuts</summary>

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

</details>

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
