# DigiPen cross-platform context

Updated: 25 December 2026. This is the engineering plan and handoff for Linux support. It is not a claim that Linux is already supported.

## Baseline and current status

- GitHub main: `3c5d5d29f07aadae85081b77c41c11752469262e` (Windows v1.0.0). Keep this working installer and all existing Windows checks.
- Shared Rust `mode.rs` is a pure state machine. `mode_runtime.rs` applies its effects through `windows_mgr.rs` and `platform/mod.rs`. Native Windows input is already isolated in `input/windows.rs` and `input/raw_input.rs`. React/TypeScript drawing, shapes, text, selection, laser and toolbar are shared.
- On main, non-Windows input monitoring is a no-op; platform fallback uses Tauri cursor-ignore/topmost. The NSIS-only packaging and Windows CI do not establish Linux support.
- A prior local experiment against an old snapshot contains X11 XI2 device classification and monitoring, session detection, Linux package config/CI and pure regression tests (21 passed locally at that time). These changes are not on GitHub main. Reuse the ideas only after checking current source; never overwrite the newer Windows fixes with the old snapshot.
- No Linux native compilation, real tablet, compositor, multi-monitor, or store validation has been established.

## Non-negotiables

One drawing engine, one mode controller, small OS-specific backends. No distro-specific branches in UI or duplicated ink code. Preserve Windows native input, pointer filtering, hit testing, hotkeys, toolbar sizing, and installer. Target-specific dependencies must stay target-specific. Conventional commits, small reviewable PRs, no direct pushes or merges to main. Keep formatting and existing tests intact. No root, raw keyboard snooping, insecure permissions, or Wayland security bypasses. Diagnostics must never collect keys, ink, screenshots, device serials or personal files.

## Architecture

```mermaid
flowchart LR
  W["Windows native input"] --> I["Shared mode intents"]
  X["Linux X11 input"] --> I
  F["Future Wayland integration"] -.-> I
  I --> M["Mode controller"]
  M --> R["Runtime effects"]
  R --> P["OS window operations"]
  R --> U["Shared toolbar and ink UI"]
```

Detect session and capabilities rather than distro names. XWayland is not a native X11 session. On X11, use XInput2 device capabilities and raw source IDs to distinguish real pen, mouse, touchpad, direct touch and synthetic events. Avoid duplicate switching, support repeated pen/mouse transitions, rediscover on device changes. Do not assume raw motion means every pen supports hover. For Wayland, investigate compositor overlay and shortcuts protocols independently; GNOME and KDE may need distinct integrations. Do not claim global pen detection without evidence.

## Implementation sequence

| PR | Scope | Status / acceptance gate |
| --- | --- | --- |
| 1 | Context + Windows regression baseline | PR #13 open; 500 switching cycles, 100 close/reopen cycles and deferred exit tests; Windows CI running |
| 2 | Platform/session capability boundary | Draft PR #14; Linux-only startup guard and classifier tests; Windows frontend passed, first Rust format check corrected |
| 3 | X11 input backend | Draft PR #15; prototype code and classifier tests, Linux native CI added; validation outstanding |
| 4 | X11 overlay/toolbar | Pending; transparency, click-through, focus, topmost, real pen hit-testing; emergency escape, DPI and monitor tests |
| 5 | Linux CI/package preview | Native CI introduced early in PR #15 to validate input; packaging remains pending |
| 6 | Wayland feasibility and integrations | Pending; prove supported compositor capabilities; manual mode only if safe, otherwise clear incompatibility |
| 7 | Optional local compatibility diagnostics | Pending; OS/session, capabilities and device availability, no personal input; issue template |
| 8 | Distribution and release | Pending; verify GitHub beta first; Flathub, Snap, AUR separately after packaging/security review |

Prefer Linux Mint Cinnamon X11 first, then Debian/Xfce X11, Ubuntu Xorg where available. Ubuntu GNOME Wayland, KDE Wayland and Arch compositors are separate validation targets. Do not promise all distributions. If a safe overlay cannot be created, fail closed (desktop accessible); if the monitor stops, release or destroy capture immediately, retain ink where possible, and report failure. Never leave an input-blocking overlay when recovery fails. Manual mode must be explicitly labelled and have a reliable exit.

## Tests and release gates

- Shared regression: 500 pen/mouse cycles, pass-through preserves existing ink windows, toolbar close/reopen, deferred stroke exits, renewed pen input, hotkey and tray recovery. Assert effects, not just state.
- Existing Windows native pointer/toolbar tests and frontend tests must continue to pass; add focused tests for earlier bugs only where missing. No UI rewrite.
- Windows 10/11 native hardware smoke: pen repeatedly reopens after mouse, toolbar pen access, clear/close controls after reopening, laser held then released, existing ink retained when switching, underlying applications clickable.
- Linux unit + integration: classify physical devices, ignore synthetic/direct touch, session detection, hotkey conflicts, successful/failed capture, no stale state on unplug/resume; verify native builds with CI.
- Linux real hardware: hover/contact, pressure, touchpad, external tablet, built-in digitizer, 100/125/150/200% scaling as supported, multi-monitor, reconnect/suspend, focus and transparency. A CI or VM pass is not hardware validation.
- Require Windows and Linux CI for relevant PRs before merge; manual acceptance before labelling Linux stable. Retain Windows v1 rollback. Begin beta through GitHub Releases, not stores. Planned v2.0-beta.1 X11 only after verified; later betas broaden hardware/distro coverage and supported Wayland integrations; v2 stable only with documented matrix. Do not bump main prematurely.

## Working protocol

Update this context as work is verified. Keep evidence and limitations explicit. Separate commits by change, base branches on latest reviewed parent, and do not merge without maintainers' review. Run existing CI remotely rather than installing heavy toolchains on the user's low-space Windows laptop.
