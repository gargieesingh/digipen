# DigiPen instructions for coding agents

Applies throughout this repository. Read any closer instructions in the directories you edit. Use [CONTRIBUTING.md](CONTRIBUTING.md) for setup and [README.md](README.md) for current product behavior.

## Before editing

1. Read the task and inspect `git status --short --branch` and the relevant diff. Preserve unrelated changes and never reset a contributor's work.
2. Locate the affected host, shared code, tests and CI rules. Treat PLAN.md and REQUIREMENTS.md as historical context. Check current code before relying on older design notes.
3. For a bug, capture a reproduction or failing test first where feasible. For platform changes, name the sessions and devices the change could affect.

## Choose the right boundary

| Area | Responsibility |
| --- | --- |
| [Ink engine](packages/ink-engine/src) | Portable editor operations, geometry, rendering and history. Keep OS APIs, Tauri commands and React state out. |
| [Overlay](apps/desktop/src/overlay) and [toolbar](apps/desktop/src/toolbar) | Translate input, display tools and route edits. Use the engine's tool state and presets. |
| [Frontend services](apps/desktop/src/shared) | Shared UI state and communication with the native host. Check both sides of an IPC change. |
| [Rust host](apps/desktop/src-tauri/src) | Mode transitions, native input, windows, tray and display coordinates. Keep OS calls behind platform boundaries. |
| [GNOME](integrations/gnome) and [Wayland](LINUX_SUPPORT.md#manual-wayland-drawing) | Host-specific integration and rendering. Reuse shared behavior where available. Keep experimental paths isolated. |
| [CI selection](.github/ci/scope.py) | Map paths to checks and their dependencies. Cover any routing change in [selection tests](.github/ci/test_scope.py). |

## Preserve these behaviors

- Separate real mouse input from pen-generated mouse events. Do not mask repeated mode changes with an arbitrary delay. Verify cancellation, focus loss and restoration of desktop input.
- Keep toolbar and shape controls clickable. Distinguish logical coordinates from physical pixels, including negative monitor origins and mixed scaling.
- Preserve the 25-edit undo limit and cross-display edit grouping. A fading laser is temporary. It must not change the permanent scene or consume undo history.
- Share geometry and editing rules across hosts. Document the host constraint if a renderer needs different behavior. Avoid adding a second copy of the editor.
- Never log raw keystrokes, desktop contents or personal file paths for debugging. Use synthetic fixtures. Follow [SECURITY.md](SECURITY.md) for sensitive findings.

## Validate and hand off

- **Docs**: preview Markdown, check changed links and run `git diff --check`.
- **TypeScript**: start with `pnpm --filter @digipen/ink-engine test` or `pnpm --filter @digipen/desktop test`. Run the workspace checks in [CONTRIBUTING.md](CONTRIBUTING.md) for shared changes.
- **Native**: follow the Rust commands in the contributor guide. Exercise the relevant input and desktop recovery paths. Software tests cannot establish physical pen compatibility.
- **CI**: run `python .github/ci/scope.py --test` for selection changes. Keep unknown paths conservative. Never skip a failing test to get a green check.

Use the existing formatters. Update lockfiles only for intentional dependency changes. Avoid unrelated refactors. Keep release tags, publishing, repository visibility, credentials and branch protection outside routine code changes unless explicitly requested.

Before handing off, review the final diff and summarize changed behavior, tests actually run, failures and untested platforms. Distinguish a local build, a PR artifact and a published release.
