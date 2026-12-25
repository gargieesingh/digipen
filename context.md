# DigiPen cross-platform context

Updated: 25 December 2026. See [Linux preview guide](LINUX_SUPPORT.md) for testing and distribution gates. This is the engineering plan and handoff for Linux support. It is not a claim that Linux is already supported.

## Baseline and current status

- GitHub main: `3c5d5d29f07aadae85081b77c41c11752469262e` (Windows v1.0.0). Keep this working installer and all existing Windows checks.
- Shared Rust `mode.rs` is a pure state machine. `mode_runtime.rs` applies its effects through `windows_mgr.rs` and `platform/mod.rs`. Native Windows input is already isolated in `input/windows.rs` and `input/raw_input.rs`. React/TypeScript drawing, shapes, text, selection, laser and toolbar are shared.
- On main, non-Windows input monitoring is a no-op; platform fallback uses Tauri cursor-ignore/topmost. The NSIS-only packaging and Windows CI do not establish Linux support.
- A prior local experiment against an old snapshot contains X11 XI2 device classification and monitoring, session detection, Linux package config/CI and pure regression tests (21 passed locally at that time). These changes are not on GitHub main. Reuse the ideas only after checking current source; never overwrite the newer Windows fixes with the old snapshot.
- Linux native compilation and unit tests have passed on the input branch; real X11 smoke testing found input-region/startup issues and is gating packages. Physical tablet, real desktop, multi-monitor and store validation remain pending.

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
| 1 | Context + Windows regression baseline | PR #13 open; Windows CI passed, including new tests |
| 2 | Platform/session capability boundary | PR #14 ready for review; Windows CI passed |
| 3 | X11 input backend | PR #15 passed Linux and Windows CI; hardware/overlay validation is still required |
| 4 | X11 overlay/toolbar | Draft PR #16; native safety preflight, focus recovery, emergency exit and Xvfb smoke test; CI pending |
| 5 | Linux CI/package preview | Draft PR #17; Linux-only deb/rpm/AppImage configuration; upload gated by native and release X11 smoke tests |
| 6 | Wayland feasibility and integrations | Feasibility documented; native Wayland still unsupported pending a safe compositor integration. |
| 7 | Optional local compatibility diagnostics | Implemented opt-in CLI and tray clipboard diagnostics on the diagnostics branch; test validation pending |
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
