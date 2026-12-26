# DigiPen Linux port | Engineering handoff

## GNOME experiment and next architectural milestone | 26 December 2026

This section supersedes older plans below. Released v1.0.0 points to a670ef4. Its Linux launcher embeds Python source and executes /usr/bin/python3 in isolated mode for native Wayland. The GTK layer-shell preview uses its own temporary ink and needs system dependencies. Windows and X11 already share the TypeScript ink engine. The GNOME probe is separate and must not be advertised as part of v1.0.0.

### Current scope

Read [the GNOME test guide](integrations/gnome/README.md). The probe owns two different actors for output and input. Only the small button remains interactive at rest. Draw enables a temporary input surface and a bounded trace. Stop, Escape, Overview, monitor changes, disable and the 15-second timer release it. The key handler is scoped to active mode. The tablet label only indicates whether a tool was reported on that press. No global device monitoring, auto-switch guarantee, permanent storage or full tool implementation. A blocked Shell can stall timers. Treat real cross-app input, transparency, physical devices and crash recovery as unverified until demonstrated. Check Actions for GNOME version and test results on the exact PR head.

### Next milestone, deliberately deferred

The maintainer wants a drawing feature changed in one place to reach every platform. Do not grow a third engine in GNOME or keep adding independent shape logic to Python. No store submissions, hardware claims or automatic deployment of the extension. Preserve Windows and X11 behaviour and keep the current manual fallback available until replacements pass.

1. Inventory the TypeScript engine, Rust history and settings, toolbar, Python state and Shell probe. Write down who owns stroke sampling, tool rules, geometry, scene state, undo, text, pressure and persistence. Record baseline behaviour before moving code.
2. Define a small versioned contract for pointer samples, logical coordinates, scale, tool selection, capability flags, draw commands and release. Add common fixtures for freehand, erase, shapes, undo, empty strokes and interrupted input. Test Windows and X11 unchanged first.
3. Extract reusable platform-independent drawing decisions from the existing engine. Prove one pen stroke end to end before selecting an implementation. Evaluate an environment-neutral JS module versus an external shared engine with a narrow interface. No DOM, Node or Tauri imports inside portable logic. Do not assume GJS, GTK and WebView can execute identical UI code.
4. Keep rendering, keyboard focus, input, compositor APIs and emergency release in adapters. Prototype versioned session D-Bus messages only if needed. Avoid synchronous calls or per-sample round trips inside GNOME Shell. Keep immediate feedback local and commit completed strokes to a single authoritative model. Reject incompatible versions and release on disconnect.
5. Run the same fixture suite across adapters, compare geometry and history, measure latency and test lock, scale, disconnect, disable and timeout. Gate migration by platform with rollback. Retire duplicate Python rules only when the replacement passes. Add one new tool once and verify its behaviour across adapters. Revisit automatic pen switching separately with consent and actual device evidence.

Keep changes in small conventional commits. The next agent should inspect main and open PRs first. Do not merge or release the experiment without approval.

## v1.0.0 release work, 26 December 2026

Supersedes earlier checkpoints. PR #20 reached main at 5d6b7ae. Native Wayland now invokes the isolated manual layer-shell renderer via system Python. It has separate temporary ink and no full canvas parity. Check the Linux workflow for the Wayland smoke test and local Flatpak, Snap and Arch diagnostics. User deferred store submissions and physical tablet testing. Do not infer either from a green run. The one-time publish-v1 workflow requires the new release request on main and successful installer builds. Check the actual GitHub release and assets before reporting publication. Future tags still use the draft workflow.

## Current work after #18, 26 December 2026

This section supersedes older build instructions below. The merged baseline is df3ec71. [Linux](https://github.com/gargieesingh/digipen/actions/runs/51905987047) and [Windows](https://github.com/gargieesingh/digipen/actions/runs/51905987099) passed on main. Do not infer results for later commits from these runs.

- Branch ci/targeted-checks-and-releases targets main. Check its actual merge state and latest Actions runs first. Preserve the Windows runtime and the Linux fail-safe. No product runtime files changed in this round.
- P0 covers selective platform CI. Read .github/ci/scope.py and changes.yml. Run python3 .github/ci/scope.py --test. Windows also tests input/linux/devices.rs. Keep that exception. Check both workflow results, including overlays. Check required branch rules before changing job names. A skipped installer on regular changes is intentional.
- P1 covers the README downloads, disposable distro installation checks and tag-driven drafts. See [release instructions](docs/releases.md). If an install job fails inspect the first dependency or loader error and correct bundle metadata before retrying. Never mask missing dependencies by preinstalling them in tests. Verify AppImage startup and uninstall paths on real desktops. Manual Mint and Windows hardware results remain outstanding.
- P2 includes tests/linux/wayland_probe.py and its fixture checks. Read [the Wayland and store plan](docs/linux/wayland-and-stores.md). Next gather live compositor reports, then test a permissioned manual overlay in isolation. Keep the startup guard until safety and recovery are proven. Store builds, publication, signing and stable promotion are pending. No release tag or publisher approval is implied.
- Update this checkpoint with links to actual hardware results and review the draft before publication. Continue with small conventional commits on GitHub. Never merge, tag or publish automatically.

## Historical checkpoint through #18

**Checkpoint: 26 December 2026, India time (UTC+05:30).** GitHub log timestamps ending in Z use UTC. Check current GitHub results before deciding what to change. The handoff covers the original failure, its verified resolution on #16 and propagation to #17 and #18.

Repository: [gargieesingh/digipen](https://github.com/gargieesingh/digipen) (private at this checkpoint). The maintainer wants work done through GitHub, separate conventional commits, small PRs and a working Windows build throughout. This handoff lives in the root of the diagnostics branch, PR #18. If you only have this document, request access to the private repository through the maintainer's approved GitHub connection. Never ask for a password, login code or token in chat.

## Start here if you have no previous conversation

DigiPen lets someone write directly over another app while the original document stays untouched. Windows v1.0.0 is the working product. We are adding Linux support in stages. The most important interaction is being able to put down a pen, use the mouse in the app underneath and pick the pen back up to draw again, repeatedly, without another keyboard shortcut.

**Latest verified result.** [PR #16 Linux checks](https://github.com/gargieesingh/digipen/actions/runs/51893476899) and [Windows installer build](https://github.com/gargieesingh/digipen/actions/runs/51893476936) passed on `44b6c7b9de92c1585a0c8f800a7c39dc65b90e99`. The independent GTK control reproduced black pixels on the legacy virtual compositor without DigiPen running. Client-side compositing preserved the expected colours. DigiPen then passed the live-background, click-through, draw/escape, toolbar close/reopen, emergency exit and compositor-loss tests. No production drawing code was changed to pass the visual test.

**Resume with the package and diagnostics checks.** The verified parent changes were synchronized into #17 at `0445b2f2f8f29fa25632115db198d7b09847b0dd` and #18 at `3f919de9cda46f05c98bfd777a31118ccc6f59f9`. The release evidence can change after this document is written. Open [#17 checks](https://github.com/gargieesingh/digipen/pull/17/checks) and [#18 checks](https://github.com/gargieesingh/digipen/pull/18/checks), match each current head revision and follow section 1. If all jobs are green, inspect the packages artifact on the latest diagnostics run, record its ID and obtain physical-device results. If a job fails, read its first failing assertion and inspect the synthetic display artifacts before editing. Do not return to the old single-pixel diagnosis unless it actually recurs.

**Scope.** The maintainer asked for this self-contained handoff before further implementation. The initial [handoff-only commit](https://github.com/gargieesingh/digipen/commit/9b3352308bec647a565b5558421ab1c9e2bd5c35) predates the controlled experiment. This revision incorporates it. The working goal is merge readiness for an experimental native X11 preview. No merge to main, stable release, public store submission, hardware certification or production Wayland support is authorized by this file.

## 1. Find the correct source

| PR | Head branch | Base | Review | Windows | Linux |
| --- | --- | --- | --- | --- | --- |
| [#13](https://github.com/gargieesingh/digipen/pull/13) | `test/linux-regression-baseline` | `main` | Open for review | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51824442264) | No Linux job |
| [#14](https://github.com/gargieesingh/digipen/pull/14) | `feat/linux-session-boundary` | #13 | Open for review | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825097841) | No Linux job |
| [#15](https://github.com/gargieesingh/digipen/pull/15) | `feat/linux-x11-input` | #14 | Check PR | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825331938) | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825332013) |
| [#16](https://github.com/gargieesingh/digipen/pull/16) | `feat/linux-overlay-validation` | #15 | Check PR | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51893476936) | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51893476899) |
| [#17](https://github.com/gargieesingh/digipen/pull/17) | `feat/linux-preview-packages` | #16 | Check PR | [Windows](https://github.com/gargieesingh/digipen/actions/runs/51894238307) | [Check packaging](https://github.com/gargieesingh/digipen/actions/runs/51894238301) |
| [#18](https://github.com/gargieesingh/digipen/pull/18) | `feat/linux-diagnostics` | #17 | Check PR | [Current checks](https://github.com/gargieesingh/digipen/pull/18/checks) | [Current checks](https://github.com/gargieesingh/digipen/pull/18/checks) |

These are the **code revisions preceding this documentation update**. The document's own commit changes the tip of #18. A workflow run number, PR number and numeric Actions run ID identify different things.

```text
main  3c5d5d29f07aadae85081b77c41c11752469262e
#13   963cd44c589cd1956a1f4af623cc5cb0a27d9059
#14   68318a82987ee1ad90e8f700821bf7b1bf993ab6
#15   ca26f9fdcc7e65015f2586a077425fe3368cdb7c
#16   44b6c7b9de92c1585a0c8f800a7c39dc65b90e99
#17   0445b2f2f8f29fa25632115db198d7b09847b0dd
#18   3f919de9cda46f05c98bfd777a31118ccc6f59f9
```

- The six PRs are stacked. Each PR compares against the preceding branch. Only #13 targets main directly. The latest branch number does not guarantee the latest code in every file.
- Previously #17 was four commits behind #16 and #18 inherited an outdated Rust test. The sync commits above resolved this divergence. The #17 diff against #16 was verified to contain only the workflow and Linux bundle config. #18 retained the separate diagnostics test and files. Recheck the diffs if branches move.
- GitHub can show a conflict-free PR while its checks are red or its base is outdated. A passing build on #15 only covers the code and tests then present. It does not include the later X11 desktop test.
- The old local experiment under `work/linux-support` was on `feat/linux-x11` at `d1a645b` with no configured remote when checked. Old notes mention 21 local regression tests there. It is not the live stack. Preserve any work in existing checkouts. Never copy a stale tree over the GitHub branches.
- The maintainer works on Windows with limited space on C: and no dedicated Linux laptop. Prefer an isolated Linux machine, existing remote environment or GitHub Actions for native builds. No large installations on the Windows laptop were requested. A GitHub CLI sign-in on the laptop does not imply credentials are present in a separate agent workspace.

### Refresh before editing

Use GitHub's PR pages and Actions if the CLI is unavailable. With an authorized CLI, these read-only commands work in Bash. Set the repository explicitly to avoid accidentally inspecting a different clone.

```bash
repo=gargieesingh/digipen
gh repo view "$repo" --json nameWithOwner,defaultBranchRef
gh api "repos/$repo/commits/main" --jq .sha
for n in 13 14 15 16 17 18; do
  gh pr view "$n" -R "$repo" --json number,state,isDraft,headRefName,headRefOid,baseRefName,mergeable,url
  gh pr checks "$n" -R "$repo"
done
gh api "repos/$repo/compare/feat%2Flinux-overlay-validation...feat%2Flinux-preview-packages" \
  --jq '{ahead_by,behind_by,merge_base:.merge_base_commit.sha}'
```

Red or pending checks can give a nonzero exit status. Read all results. If a PR was merged, closed, retargeted or superseded, follow its successor and compare current files. Never recreate the old branch layout blindly.

```bash
sha=$(gh pr view 16 -R "$repo" --json headRefOid --jq .headRefOid)
gh run list -R "$repo" --commit "$sha" --event pull_request --limit 10
gh run view 51834244690 -R "$repo" --log-failed   # historical reference only
```

For the newest run, substitute the current run ID. Check the failing step, the first relevant error and its surrounding log. If the job is running, wait for completion before interpreting an unavailable log. Confirm the tested revision and merge base. If the base has moved since the test, verify the combined changes again.

With a GitHub connector, use PR metadata, compare commits, fetch file by exact revision, list runs by head SHA, fetch jobs by run ID, then fetch logs by job ID. Check the branch tip again before writing. Use the current blob SHA for file updates, or a tree based on the correct parent and an expected branch SHA for ref updates. Do not force-push. With a clone, check `git remote -v`, `git status --short --branch` and `git fetch origin` before switching. Leave unrelated changes intact. Use a clean worktree when needed.

## 2. What the user expects to keep working

| Interaction | Correct behaviour |
| --- | --- |
| Idle | The toolbar is hidden. Desktop apps receive clicks and keyboard input. Existing annotations remain visible. |
| Pen hover or contact on supported devices | Enter drawing mode and reveal the complete toolbar. Repeat reliably after mouse or touchpad use. Hover is driver dependent. |
| Mouse or touchpad after pen use | Return to desktop interaction. A mouse movement during an active stroke waits for stroke completion. Renewed pen activity cancels a pending exit. |
| Manual drawing | Ctrl+Shift+D enters drawing. Mouse use alone must not immediately end a manually started drawing session. Pen use can switch it to automatic handling. Esc leaves drawing when appropriate. Text editing must retain normal text controls. |
| Tool access | A pen, highlighter or eraser over the toolbar or open shape panel operates the controls. No ink or erasing behind the controls. Clear and Close remain visible after reopening. |
| Close versus hide | The X button destroys the drawing windows and discards session ink/history. The tray process remains. A new pen signal, the shortcut or tray action must recreate the windows. Ordinary pass-through must preserve ink. |
| Emergency Linux exit | Ctrl+Alt+Shift+D terminates DigiPen directly to release input. Unsaved ink is lost. Only test this inside an isolated session. |

Existing UI is intentional. Keep the five size dots, Highlighter to the left of Pen, horizontal colours followed by Text, Select and Shapes, then the laser, stroke eraser, undo, clear and close controls. Keep the compact shape panel, Outline/Fill and Sketch toggles, cloud, shared rectangle/square tool, ellipse, triangle, diamond, line and arrow. Preserve the hand-drawn outlines, clipped diagonal shading, connected arrow endpoints, selection and editing, and the laser trail that stays visible through a continuous stroke and fades together after lift. Do not reintroduce the More menu, screenshot or redo buttons, partial eraser or width sliders. Internal commands may exist even if no button is exposed.

Windows-specific features include native pen detection, compatibility mouse filtering, native toolbar protection and Alt-hold drawing. Keep Windows v1 as a rollback option. Linux parity for Alt, shortcut forwarding, pressure, mixed DPI and hardware behaviour remains to be verified. Do not redesign the shared toolbar or drawing engine to fix a Linux window-system issue.

## 3. How the code fits together

DigiPen uses Tauri 2, Rust, React/TypeScript and a shared Canvas ink engine. Windows uses WebView2. The Linux preview uses GTK3, WebKitGTK 4.1 and X11. X11 is the desktop display system. Xvfb provides a virtual X11 screen. Openbox manages the windows. A compositor such as xcompmgr blends them into the visible picture. **An empty input region allows clicks to pass through. A transparent picture requires the pixels to blend correctly. These are independent properties.**

```mermaid
flowchart TD
    W["Windows hooks and raw input"] --> I["Shared input intents"]
    X["Linux XInput2 device monitor"] --> I
    H["Hotkeys and tray actions"] --> I
    I --> M["mode.rs decides state and effects"]
    M --> R["mode_runtime.rs applies effects"]
    R --> N["windows_mgr.rs creates and positions windows"]
    N --> P["Windows or Linux platform code"]
    R --> U["Toolbar and overlay WebViews"]
    U --> E["Shared ink engine and canvas"]
    U -->|Stroke start and end| I
    U -->|Toolbar hit rectangles| N
```

Use the following file map. Native paths below are relative to `apps/desktop/src-tauri/src/` unless specified. Open the files at the correct branch. For example, [the overlay code at #16's checkpoint](https://github.com/gargieesingh/digipen/blob/0499b4a77c19d632dcbe650a3bc44eaee9efa55a/apps/desktop/src-tauri/src/platform/linux/x11.rs) is included in the synchronized branches.

| Where | Responsibility and useful entry points |
| --- | --- |
| `lib.rs`, `platform/mod.rs`, `platform/linux.rs` | Select the backend at compile time. Check the session before Linux creates windows. On Linux create windows before starting input monitoring to avoid missing immediate pen activity. The other targets retain their previous ordering. #18 handles the diagnostic CLI before opening windows. |
| `input/windows.rs`, `input/raw_input.rs`, `input/pointer.rs` | Existing Windows input paths and compatibility filtering. Shared mouse movement threshold is 8 physical pixels at this snapshot. Avoid changing it to fix a compositor issue. |
| `input/linux/devices.rs` | Classify physical devices using pressure, relative motion, touch type and name hints. Touchpads can report pressure. Ignore direct touch, tablet pads, XTEST and unknown devices. DeviceTracker suppresses consecutive duplicate kinds. |
| `input/linux/mod.rs` | Observe XI2 raw motion/button and device hierarchy changes using x11rb. Map source IDs to devices. After pen use, require sufficient cursor displacement for a mouse move or handle a mouse button. Re-enumerate on hierarchy change, reset tracking and send StrokeEnded. Register limited shortcut grabs. Check compositor ownership periodically. |
| `mode.rs` | Pure state machine. PassThrough, Draw with a reason, Closed. Inputs include PenSeen, MouseSeen, HotkeyDraw, Escape, CloseClicked, StrokeStarted and StrokeEnded. Tests cover 500 switching cycles, 100 close/reopen cycles, duplicate intents and deferred exit. |
| `mode_runtime.rs` | Receive intents, apply effects, change click-through and Escape capture, create/show/hide/destroy windows, update mode and notify WebViews. Linux exits on critical window failures to avoid trapping the desktop. Destroying windows also clears history and selection. |
| `windows_mgr.rs` | One overlay per monitor, one hidden toolbar. Position in physical pixels and account for monitor scale. Track the toolbar layout and generation to avoid a stale fade-out hiding a reopened toolbar. Linux sets pass-through before first show. Windows retains the existing after-show order. |
| `platform/linux/x11.rs` | Validate SHAPE 1.1, compositor ownership and EWMH window manager. Realize GDK windows on the GTK thread, check X11 type, get XID, apply and verify input regions, handle frame reparenting, scale toolbar hit rectangles, raise toolbar and restore focus around text input. |
| `platform/windows.rs`, `text_input.rs` | Platform-specific native hit testing and keyboard focus. Protect toolbar interactions and return focus to the underlying app after editing. |
| `apps/desktop/src/overlay/`, `apps/desktop/src/toolbar/`, `packages/ink-engine/` | Shared UI, pointer handling, drawing, selection and rendering. Check overlay HTML/CSS and WebView transparency only after validating the X11 environment. |
| `apps/desktop/src-tauri/Cargo.toml`, `Cargo.lock` | Put Linux dependencies under the Linux target. x11rb with shape/xinput features, gtk and gdkx11-sys are used by #16. #18 adds Linux clipboard support with arboard. Keep the lockfile consistent and use locked checks. |
| `tests/linux/x11_smoke.py`, `.github/workflows/linux.yml` | End-to-end desktop test and Ubuntu 22.04 CI. Read the workflow at the branch under investigation. #17 adds a release packaging job. |
| `.github/workflows/windows.yml` | Existing Windows frontend checks, Rust formatting, Clippy with warnings denied, tests, NSIS build and installer artifact. Preserve this workflow and Windows bundle defaults. |
| `apps/desktop/src-tauri/tauri.linux.conf.json` | #17 Linux-only bundle targets, deb, rpm and AppImage. |
| `diagnostics.rs`, `tray.rs`, [LINUX_SUPPORT.md](LINUX_SUPPORT.md), [Wayland and store notes](docs/linux/wayland-and-stores.md) | #18 provides opt-in compatibility reporting and test/distribution guidance. |

**Non-negotiable safety behaviour.** Do not block the underlying desktop on startup, capture failure or monitor loss. Never alter the root window or an unrelated application's input region. The current frame code walks the X11 parent chain and checks the window manager's client list for shared frames. Review it on additional window managers, especially shared containers and reparenting events. Fail safely if ownership is uncertain. Do not require root at runtime, access to all input devices, recording keys or weakening Wayland security.

## 4. What actually failed and what changed

The file `linux.yml` lists steps for GitHub Actions. A red workflow means at least one required step failed. The summary's green Vitest rows only describe frontend tests. A warning about older Node-based Actions is separate from the errors below.

| Historical run | First useful evidence | Resulting change or lesson |
| --- | --- | --- |
| [51828389330](https://github.com/gargieesingh/digipen/actions/runs/51828389330) | The overlay did not expose the expected empty input region. | Relying only on Tauri cursor-ignore was insufficient in this setup. Inspect X11 SHAPE regions directly. |
| [51829555289](https://github.com/gargieesingh/digipen/actions/runs/51829555289) | Native handle unavailable at startup. | Realize the GTK window on its owning thread before requesting its XID. |
| [51831549433](https://github.com/gargieesingh/digipen/actions/runs/51831549433) and [51832066932](https://github.com/gargieesingh/digipen/actions/runs/51832066932) | Rust tests failed to compile. X11 Rectangle lacked PartialEq, then a local variable shadowed the input ToolbarRect, producing E0308. | Compare individual fields using a distinct output variable. Corrected in #16. The old #17 and #18 runs also showed E0308 before the branches were synced. |
| [51833003815](https://github.com/gargieesingh/digipen/actions/runs/51833003815) | Unit checks passed. A test application underneath the overlay did not receive the click. | Added a baseline click before launching DigiPen, frame checks and map-event handling. See commits `c2cb731` and `0499b4a`. |
| [Linux run #19, job 160249910221](https://github.com/gargieesingh/digipen/actions/runs/51834244690/job/160249910221) | Step 14, Exercise real X11 overlays, timed out on the visual comparison. | Historical failure. Initial click-through passed. See the independent experiment in section 5. |

### Run #19, exact evidence

At [the failing check](https://github.com/gargieesingh/digipen/blob/0499b4a77c19d632dcbe650a3bc44eaee9efa55a/tests/linux/x11_smoke.py#L126-L161), the script starts `xcompmgr -a`, creates a white test application, clicks it, and saves raw bytes for screen point (640, 400). It launches the real debug binary on Xvfb with Openbox, waits for the overlay, checks its input shape and verifies the toolbar starts hidden. It then clicks the same point and checks that the underlying test application received a button press. Only then does it run the failing visual comparison.

```text
tests/linux/x11_smoke.py, line 157, in main
AssertionError: Timed out waiting for transparent overlay renders the same underlying pixel
```

- Passed on this revision: 104 ink-engine tests, 4 desktop tests, Rust formatting, 69 Rust tests, Linux Clippy, debug build, refusal of non-composited startup, probe click before launch and initial click-through after launch. The test reached line 157, so the preceding assertions ran. The combined success print comes later and was never reached.
- Unproven: the visual difference's size, colour, duration beyond the timeout, whether the user would see an opaque window and whether the issue occurs on Mint. No screenshot or expected/observed sample was recorded in this revision.
- Never reached in run #19: three manual draw/Escape cycles, toolbar stacking and close, reopening, emergency quit and compositor-loss recovery. These passed on the later #16 revision recorded in section 5. Physical pen validation is outside XTEST coverage.
- [Windows build #87](https://github.com/gargieesingh/digipen/actions/runs/51834244741) succeeded for the same #16 revision. This is build and automated-test evidence only.
- Run #19 took about 17m46s overall. Linux dependency installation consumed roughly 12m41s. The failed visual wait was about 20 seconds. Repeating the whole build without new evidence is expensive.

## 5. Controlled experiment and reproduction

Implemented in [9e38245](https://github.com/gargieesingh/digipen/commit/9e3824538ccf4c8dff72ef9f1d00c54ee4790b7b) and [44b6c7b](https://github.com/gargieesingh/digipen/commit/44b6c7b9de92c1585a0c8f800a7c39dc65b90e99). The [display job](https://github.com/gargieesingh/digipen/actions/runs/51893476899/job/160440097316) recorded these exact values.

| Case | Left | Centre | Right | Meaning |
| --- | --- | --- | --- | --- |
| Bare synthetic desktop | 295DA8 | EEF4DA | BE632C | Known baseline |
| GTK and legacy -a | 000000 | FF00FF | 000000 | The opaque marker appeared but both transparent areas went black, even with no DigiPen process. |
| GTK and -n | 295DA8 | FF00FF | BE632C | The marker and both transparent areas rendered correctly. |
| DigiPen and -n | 295DA8 | EEF4DA | BE632C | All three background patches were visible. |
| Background changed under DigiPen | 295DA8 | 32775A | BE632C | A live repaint was visible. |

The comparison explains the failure on this synthetic desktop. It cannot establish the behaviour of every real compositor. The legacy -a comparison is recorded as an informational experiment. The -n GTK control and real app assertions must pass. A traceback from the legacy comparison can therefore appear in a successful display log. Inspect the required step and its evidence.

[Actual X11 integration log](https://github.com/gargieesingh/digipen/actions/runs/51893476899/job/160441894033) | [GTK evidence](https://github.com/gargieesingh/digipen/actions/runs/51893476899/artifacts/17891110563) | [DigiPen evidence](https://github.com/gargieesingh/digipen/actions/runs/51893476899/artifacts/17890279943). Artifacts expire. The final compositor-unavailable message is expected only after the test intentionally stops the compositor and confirms desktop access. The short-lived x11-test-executable is for CI, never the installer.


### A. Reproduce without rebuilding on every edit

Use the verified latest #16 source in a clean Linux worktree. Start with the runner's Ubuntu 22.04 x86-64 environment. Use Node 22, pnpm 10.28.0 from the root package.json and stable Rust with rustfmt and Clippy. Use an isolated machine you control. The following commands are for Bash on Linux, from the repo root. Install packages only inside the disposable development environment. Never start this test against someone's real desktop. It sends global shortcuts and terminates its own compositor.

```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev libxdo-dev libssl-dev build-essential xvfb xauth xdotool openbox \
  xcompmgr dbus-x11 python3-xlib python3-pil python3-gi python3-gi-cairo gir1.2-gtk-3.0
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm --filter @digipen/desktop build
(
  cd apps/desktop/src-tauri
  cargo fmt --check
  cargo test --locked
  cargo clippy --locked --all-targets
)
pnpm --filter @digipen/desktop tauri build --debug --no-bundle
```

Reuse the compiled executable while editing only the test harness. Rebuild when the native code, compiled frontend or build configuration changes. Use a fresh display per experiment and impose an overall timeout.

```bash
export DIGIPEN_X11_REPORT="$(mktemp -d)"
bash tests/linux/run_x11.sh --control -n
bash tests/linux/run_x11.sh apps/desktop/src-tauri/target/debug/digipen
echo "$DIGIPEN_X11_REPORT"
```

Optional historical comparison: `bash tests/linux/run_x11.sh --control -a` is expected to fail on the recorded fixture. Keep each run's files in a distinct directory. The wrapper launches Xvfb, a separate D-Bus session and the test with a 180-second timeout. Direct invocation of the old Python command is intentionally guarded.

### B. Establish an independent GTK control

The helper lives in `tests/linux/x11_evidence.py`. The procedure below explains the test design for maintainers. Check the existing implementation before adding anything.

1. In a new isolated Xvfb session, start Openbox and the compositor and wait for actual window-manager and compositor ownership. Use the same resolution, root depth, GTK backend and WebKit graphics settings as the app test. Log the versions, screen depth and compositor arguments. Keep GDK_BACKEND=x11, XDG_SESSION_TYPE=x11 and the existing WEBKIT_DISABLE_DMABUF_RENDERER=1 baseline. Unset WAYLAND_DISPLAY and WAYLAND_SOCKET only inside the test session.
2. Draw three distinct opaque colour patches on the underlying test window. Reference points in screen coordinates are (380,300), (640,400), (850,500). RGB values: #295DA8, #EEF4DA, #BE632C. Use the probe's translated origin to paint in its local coordinates. Check each point lands inside its patch. Verify the baseline colours and the baseline click before starting the transparent control. If this fails, fix the fixture first.
3. Launch only a small GTK3 RGBA window in a separate process, without Tauri or DigiPen. It should cover all three points. Clear it to alpha zero with Cairo's SOURCE operator, then draw a fully opaque magenta marker over the centre point. A correct capture must show both original outer colours and the magenta centre. If all points remain unchanged, a missing window or a bad capture path could have produced a false pass. Confirm the window is mapped and the process stays alive.
4. Compare the existing `xcompmgr -a` and the default client-side `xcompmgr -n` in separate fresh displays. Change only that variable. Record outcomes for both. The [xcompmgr manual](https://manpages.debian.org/bookworm/xcompmgr/xcompmgr.1.en.html) describes the modes. The evidence above supports -n in CI. Do not silently retry a failing test with different settings.
5. Run DigiPen on a fresh copy of the verified fixture without the marker. All three reference colours must remain visible and the probe must actually receive clicks. Require several stable readings after mapping. For stronger evidence, change one underlying patch while DigiPen is open and require that the new colour becomes visible too. An opaque or frozen overlay must fail.
6. If using Python GI and Pillow, add `python3-gi python3-gi-cairo gir1.2-gtk-3.0 python3-pil` to the relevant isolated runner jobs. Verify the imports before launching the test. Use the screen's visual masks, byte order, bits per pixel and stride to decode RGB, or assert a supported Xvfb format explicitly. A 24-bit image can occupy 32 bits per pixel. Save raw bytes as well as decoded RGB for diagnosis. A padding-byte difference is only a hypothesis until measured.

### C. Save evidence even when the test fails

The current artifacts are named `x11-display-<attempt>`, `x11-overlays-<attempt>` and, on packaging branches, `x11-packages-<attempt>`. Retention is seven days. Look for `gtk-a`, `gtk-n` or `digipen` inside.

- Capture only the CI-owned synthetic desktop. Do not add screenshot collection to the shipped application, normal user sessions or the compatibility diagnostics command. Use a dedicated output directory outside the temporary profile, e.g. `/tmp/digipen-x11/<case>/`. Require an explicit test environment and isolate each compositor and debug/release case.
- Save `before.png`, `after-launch.png`, `failure.png` and, when reached, a toolbar/drawing screenshot. The JSON records coordinates, expected and actual RGB, raw bytes, depth, visual ID, size, mapping state, input regions for the windows supplied, elapsed time and the Actions checkout SHA (often the PR test merge). Read the assertion in the job log. If a later bug needs it, add scale and full stacking/focus diagnostics.
- Copy the test app's stdout and stderr before removing the temporary profile. Avoid full environment dumps, credentials, unrelated user data or host screenshots. In the exception handler capture evidence **before** terminating windows. Preserve the original exception if screenshot capture fails. In a finally block stop child processes in reverse order, wait for exit, and close the X connection.
- Upload the explicit evidence directory with an artifact step using `if: always()` and a short retention period. Give each job and attempt a distinct name. Keep diagnostic uploads separate from installer uploads, which require successful tests. Do not use continue-on-error on release safety checks.
- The legacy -a experiment exercised the failure path. A further optional check is a deliberately opaque full-window control in the isolated fixture. The visual assertion must reject it and the report must include the expected and observed colours. Keep a positive control as well.

### D. CI jobs and what to inspect

The four jobs on #16 are frontend, display, native and overlays. The additional packages job on #17/#18 depends on overlays. Preserve the existing Windows workflow.

| Job or step | Purpose |
| --- | --- |
| Fast checks | Verify the Python harness parses, frontend lint/types/tests and Rust formatting. Prefer short feedback before installing a full toolchain. |
| Display control | Run the independent GTK test using only X11/GTK dependencies. Make this runnable without a Rust build. Clearly label any comparison-only case versus the selected required configuration. |
| Native build | Keep Rust tests, Clippy, locked dependencies and a debug executable with the built frontend. Cache dependencies. Record the source SHA and avoid reusing a stale app binary. |
| X11 integration | Require a functioning control and the matching binary. If transferring an executable between jobs, restore execute permission and runtime libraries. Always save isolated test evidence. Re-run the harness alone where possible. |
| Packages, #17 onward | Require successful Linux tests. Build the release packages, test the release executable and inspect all package contents before publishing any preview artifact. |

Test the final setup on at least two clean sessions to catch startup races. Record evidence from the same revision. Give jobs timeouts and a concise job summary naming the failing assertion and linking the diagnostic artifact. Do not repeatedly push formatting-only experiments to all three branches.

### E. Decide where to fix the bug

| Observation | Next action |
| --- | --- |
| Baseline click or known colours fail before any overlay | Inspect probe coordinates, exposure events, image decoding and display readiness. |
| GTK control fails in both modes | Check the capture source, compositor readiness and RGBA visual. Reproduce on a second isolated display. A GTK control failure cannot identify a DigiPen bug. |
| GTK fails with -a and passes with -n | Use the verified configuration for the required test, retain the comparison evidence and test DigiPen in that environment. Assess how to report an incompatible real compositor safely. |
| GTK passes, DigiPen changes visible RGB | Compare GTK-only, WebKitGTK and Tauri layers. Inspect native visual/depth, WebView background, transparent builder options, overlay CSS, canvas clear and first frame. Change one layer at a time. |
| Raw bytes differ but displayed RGB, markers and live background changes all pass | Correct pixel decoding, documenting the observed format. Do not widen tolerances to conceal meaningful changes. |
| Click-through regresses | Inspect pointer target, XID, parent frames and SHAPE regions before and after mapping. Preserve the prior baseline click and real button-event checks. |
| Later toolbar/exit checks fail | Identify the exact new assertion. Check readiness, hotkey registration, stacking, hit rectangles, focus and delayed hide generation. Reproduce that step independently before modifying code. |

Never mark the integration green by skipping the assertion, merely increasing the timeout, forcing the overlay invisible or allowing a silently blocked desktop.

## 6. Finish the stack without losing work

The initial synchronization in steps 1 to 3 is complete. Repeat these steps if another parent change is required.

1. On #16 make focused changes for diagnostics, CI and the evidence-based fix. Keep a separate conventional commit for each meaningful change. Verify formatting before pushing. Confirm Windows and Linux runs correspond to the latest revision. Do not confuse a cancelled older Windows run with a regression.
2. Once #16 is validated, bring its latest changes into #17 using a normal merge of the parent branch into the child on a clean checkout. This is branch synchronization, separate from approval to merge a PR into main. Inspect conflicts before committing. Preserve #17's Linux bundle file, push-to-main workflow trigger, package dependencies, release smoke test and installer upload gate. If the workflow jobs changed, update `needs` to require the actual completed tests.
3. Bring the resulting #17 into #18. Retain CLI early exit, sanitized diagnostics, tray action, Linux arboard dependency, diagnostic-only startup test, new visual checks, this handoff and both support documents. Check that diagnostics still run on an unsupported display without creating an overlay. Do not use an old full-file replacement to resolve conflicts.
4. Review each PR's diff against its updated parent. #17 should add packaging and associated CI. #18 should add diagnostics, its tests and documentation. Check for unintended Windows, frontend or version changes. Verify the exact final Linux and Windows workflows, including release binary tests on #17 and #18. Download and inspect diagnostics before changing anything else if a check fails.
5. Recheck #13 through #18 in dependency order for outstanding review comments, base changes, required checks and draft status. A maintainer may choose to merge reviewed prerequisites first. Keep incomplete work in draft. If a parent is merged by squash or rebase, its original SHAs may no longer be ancestors of main. Compare the child against the new base and isolate only its changes before retargeting. Do not delete parent branches while an open PR depends on them. Do not merge, force-push, publish a release or submit to a store without authorization.

Useful checks after synchronizing a child branch (replace the refs if the stack has changed):

```bash
git fetch origin
git merge-base --is-ancestor origin/feat/linux-overlay-validation origin/feat/linux-preview-packages
git diff --stat origin/feat/linux-overlay-validation...origin/feat/linux-preview-packages
git diff --stat origin/feat/linux-preview-packages...origin/feat/linux-diagnostics
git diff --check origin/main...HEAD
git status --short --branch
```

### Review risks after the visual issue

These are review questions, not proven bugs. Keep unrelated changes separate.

- Can the map-event callback reset click-through to true if drawing starts before the first map or during reopen? Verify intended mode against the real input region after rapid toggles.
- The device tracker deduplicates the most recent device kind. Test close and then pen activity without intervening mouse movement. Ensure another pen observation can recreate the windows without continuously reopening after an explicit close.
- On any XI hierarchy change the monitor currently resets tracking and sends StrokeEnded. Verify actual unplug recovery and unrelated hotplug mid-stroke. Inspect accidental extra switching and whether repeated pointer queries on high-frequency motion add latency.
- Check how the frame lookup handles a disappearing client, shared containers, missing metadata and nested parents. Never apply an empty input region to the root or someone else's frame. Verify that losing the compositor while drawing releases the desktop promptly.
- Preserve text editing, Esc routing, focus restoration if the previous window closed, and shortcut conflicts with other apps. Avoid treating synthetic XTEST movement as a real pen. Hardware testing must cover devices that report only contact or lack pressure.

## 7. Acceptance and distribution

### Automated evidence before calling the Linux preview merge-ready

- [ ] Current branches and code revisions recorded, diffs clean and existing Windows workflow green.
- [ ] Frontend checks, Rust format, tests, Clippy and debug build pass. Test counts can rise as coverage is added.
- [x] On #16, the independent control detected the bad compositor and the visible marker. Screenshots and colour measurements were uploaded.
- [x] On #16, non-compositing startup is refused. The actual overlay is visually transparent, the toolbar starts hidden and an underlying window receives clicks.
- [x] On #16, three Ctrl+Shift+D and Escape cycles capture clicks in draw mode and restore them afterwards. Toolbar stacks above ink. Close works and a fresh drawing session can be opened.
- [x] On #16, emergency exit and compositor loss both release the desktop. Startup and shutdown leave no hanging child processes.
- [ ] Updated #17 and #18 pass debug and release tests. Installer contents, architecture, names and artifact IDs match the tested revision. Diagnostic-only launch and safe clipboard output are verified.

### Manual checks before claiming hardware support

First target Linux Mint Cinnamon on native X11, x86-64, with compositing enabled. Then validate Debian 12 Xfce/X11, Ubuntu Xorg where available, and a compatible Fedora X11 system for RPM. Check `echo "$XDG_SESSION_TYPE"` on the real desktop. DISPLAY alone can also be present under Wayland. No universal distro, Wayland or ARM compatibility has been established.

A Windows-hosted Mint VM with an external USB tablet passed through to the guest can help. Confirm the guest actually sees a pen, not just a virtual mouse. A real Linux machine with a native digitizer or USB tablet is stronger evidence. The maintainer has not confirmed a physical tester. Do not require a Linux laptop merely to run the automated work.

1. On Windows 10/11 and Mint X11, verify the normal desktop works immediately after launch. Draw with a pen, return to mouse/touchpad, then bring the pen back. Repeat at least 20 times. No extra shortcut should be needed. Preserve ink through ordinary device switches.
2. Test hover and contact separately, pressure, a long continuous stroke, accidental mouse activity mid-stroke and quick toolbar taps with pen and eraser. Check that the highlighter uses the size dots and no tool inks the toolbar.
3. Check Clear, Close, pen reopening, all rightmost toolbar controls, text focus and return, moving and resizing shapes with attached arrows, sketch fill and whole-trail laser fading after lift.
4. Check display edges, panels, a second monitor, mixed scaling at 100/125/150/200 percent where supported, suspend/resume, USB reconnect, switching device and shortcut conflicts. In disposable sessions test emergency exit and loss of compositing.
5. Record the OS/version, desktop, display session, package, commit, device type, steps, expected/observed results and pass/fail. Leave untested rows marked untested. Review any optional report before sharing. Do not collect private ink, real desktop screenshots, serial numbers, keystrokes, tokens or personal paths in compatibility reports.

### Packages, diagnostics and future work

- On #17 and later, `pnpm build` on Linux should produce bundles underneath `apps/desktop/src-tauri/target/release/bundle/{deb,rpm,appimage}/`. The release test executable is `apps/desktop/src-tauri/target/release/digipen`. Verify Debian metadata and contents with dpkg-deb, RPM metadata and contents with rpm, and AppImage extraction plus an executable AppRun. Test install, launch, uninstall and reinstall on matching clean distributions.
- The intended GitHub Actions artifact is `DigiPen-linux-x11-preview-amd64`. An older packaging-only run `51828710658` produced artifact `17865528691` before desktop safety was established. **Do not recommend or distribute that build.** Use only a new green run that tests the exact release executable and verifies packages. Record its URL and SHA. Private GitHub access and artifact retention apply. A compiled installer alone does not establish working Linux support.
- On #18, run `digipen --diagnostics` or use the tray's Copy compatibility diagnostics action. The CLI should report safe technical fields, session, compositor and input capabilities and hardware-test status without launching the overlay. Detected devices are candidates only. Keep compatibility diagnostics local and opt-in. The CI screenshots are confined to the isolated synthetic display and are unrelated to this user-facing feature.
- Native Wayland and XWayland are excluded by the preview's session check. The research in [docs/linux/wayland-and-stores.md](docs/linux/wayland-and-stores.md) describes the next experiments. A transparent layer and a global shortcut do not by themselves provide background pen detection. Evaluate layer-shell on supported KDE/wlroots compositors, portal-authorized manual activation, release and revocation, and GNOME integration separately. Label limited manual mode honestly. Never request broad input access as a workaround.
- Keep Windows v1 available. A future v2.0-beta.1 X11 preview was proposed, with a GitHub beta before store submissions. No version bump or release has been approved. Flathub, Snap Store and AUR each need separate packaging, permissions, license/source and maintainer review. No store submission or public publication has been completed.

## 8. Leave the next handoff current

After each meaningful milestone update the date and timezone, base/head SHAs, PR and run links, first failing step, the exact observed evidence, remaining untested cases and next experiment. Separate committed work, local drafts and hypotheses. If a user asks for a status update, say what passed and what is still blocked in plain language. Avoid repeated progress messages while the same job is waiting.

**Copyable resume instruction for a new agent**

> Read this file completely. Verify the current private GitHub PRs and branch tips before editing. Inspect #17 and #18 release checks and actual package artifacts first. The GTK control and isolated diagnostics in section 5 already exist. If a failure recurs, inspect its evidence and use the decision table. Reproduce the failure, make the smallest justified correction and verify both Windows and Linux. Propagate reviewed fixes through the dependent branches without dropping packaging or diagnostics. Update this handoff with evidence. Report which PRs are ready, what is untested and any genuine blocker. Leave main and public releases under maintainer control.
