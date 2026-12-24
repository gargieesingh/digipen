# DigiPen architecture diagrams

These diagrams document the Windows mode lifecycle, application architecture and input-to-rendering data flow. The editable Mermaid sources are below. The static SVG exports in this directory are used by the main README so they do not require client-side Mermaid rendering.

## Drawing mode lifecycle

```mermaid
stateDiagram-v2
    [*] --> PassThrough: App running
    PassThrough --> Drawing: Pen detected / shortcut / Alt hold
    Drawing --> PassThrough: Mouse after pen / Esc / Alt release
    Drawing --> Closed: Toolbar X
    Closed --> Drawing: Reactivate session
    note right of PassThrough
        Desktop interactive
        Existing ink visible
    end note
    note right of Drawing
        Toolbar visible
        Drawing enabled
    end note
    note right of Closed
        Session ink cleared
        Tray process remains
    end note
```

## System architecture

```mermaid
flowchart TD
    DEV["Pen · Mouse · Touchpad · Keyboard"]
    subgraph NATIVE["Native Windows host · Rust + Tauri"]
        INPUT["Input monitor: raw digitizer + global hooks"]
        MODE["Mode controller: input intents to window effects"]
        WM["Window manager: DPI, regions, click-through"]
        CORE["App services: tool state, history, settings, tray"]
        INPUT --> MODE --> WM
    end
    subgraph UI["React + TypeScript · WebViews"]
        BAR["Floating toolbar"]
        OVERLAY["Transparent overlay per display"]
    end
    subgraph ENGINE["Shared TypeScript ink engine"]
        EDIT["Editor: gesture handling"]
        GEOM["Geometry: smoothing, shapes, bindings"]
        SCENE["In-memory scene: strokes, shapes, text"]
        LASER["Temporary laser trail"]
        RENDER["Canvas 2D renderer"]
        EDIT --> GEOM --> SCENE --> RENDER
        EDIT --> LASER --> RENDER
    end
    SCREEN["Windows desktop / active application"]
    DEV --> INPUT
    DEV -->|Drawing gestures| OVERLAY
    WM -->|Show / hide / hit-test| BAR
    WM -->|Window mode| OVERLAY
    BAR <-->|Tauri IPC| CORE
    CORE <-->|Tool and history events| OVERLAY
    OVERLAY --> EDIT
    RENDER -->|Draw pixels| OVERLAY
    OVERLAY -->|Composited above| SCREEN
    DEV -.->|Pass-through input| SCREEN
    classDef native fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    classDef ui fill:#f3e8ff,stroke:#9333ea,color:#581c87
    classDef engine fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef io fill:#fef3c7,stroke:#d97706,color:#78350f
    class INPUT,MODE,WM,CORE native
    class BAR,OVERLAY ui
    class EDIT,GEOM,SCENE,LASER,RENDER engine
    class DEV,SCREEN io
```

## Data flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Win as Windows input
    participant Host as Rust mode controller
    participant UI as Overlay WebView
    participant Ink as Ink engine
    participant Canvas as Canvas renderer
    User->>Win: Bring pen into range
    Win->>Host: Pen activity intent
    Host->>UI: Enable drawing / show toolbar
    User->>UI: Pen down + move (position, pressure)
    UI->>Host: Stroke active
    UI->>Ink: Convert pointer samples into ink
    Ink->>Canvas: Render live preview
    User->>UI: Pen up
    UI->>Ink: Finish gesture and commit change
    Ink->>Canvas: Render updated scene
    UI->>Host: Stroke ended / history change
    User->>Win: Move mouse or touchpad
    Win->>Host: Mouse activity intent
    Host->>UI: Pass-through / hide toolbar
    Note over UI,Canvas: Existing ink stays visible
    User->>Win: Bring pen back into range
    Win->>Host: Pen activity intent
    Host->>UI: Resume drawing with existing scene
```
