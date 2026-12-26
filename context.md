# DigiPen Linux port | Engineering handoff

**Checkpoint: 26 December 2026, India time (UTC+05:30).** GitHub log timestamps ending in Z are UTC, so the latest run below is dated 25 December in its logs. This file describes a point in time. Refresh GitHub before deciding what to change.

Repository: [gargieesingh/digipen](https://github.com/gargieesingh/digipen) (private at this checkpoint). The maintainer wants work done through GitHub, separate conventional commits, small PRs and a working Windows build throughout. This handoff lives in the root of the diagnostics branch, PR #18. If you only have this document, request access to the private repository through the maintainer's approved GitHub connection. Never ask for a password, login code or token in chat.

## Start here if you have no previous conversation

DigiPen lets someone write directly over another app while the original document stays untouched. Windows v1.0.0 is the working product. We are adding Linux support in stages. The most important interaction is being able to put down a pen, use the mouse in the app underneath and pick the pen back up to draw again, repeatedly, without another keyboard shortcut.

**Resume on PR #16 for the active bug.** At this checkpoint the Linux app builds, launches and passes an initial mouse click through to a test window. Its visual transparency check times out on a virtual X11 desktop. The last run gives no image or before/after colour values. We do not know whether the cause is DigiPen, the compositor, the test's pixel reading or a combination.

**The next agreed task is to make this failure observable.** Run an independent transparent GTK window with a visible marker on the same test desktop. Record the desktop before launch, after launch and on failure. Compare the active compositor configuration with an alternative. Keep the existing desktop-safety tests. Diagnose first, then change the smallest responsible component. Do not spend another full CI run on an unchanged hypothesis.

The maintainer interrupted the initial drafting of that work to request this document first. Only the handoff is being committed in this step. The proposed GTK control, screenshots, new workflow jobs and colour comparison below were **not committed or executed** at the time of this checkpoint. No Linux release is approved. No merge into main was authorized. A future agent should work through independently actionable fixes, verify the results and stop at merge readiness or a concrete blocker that requires the maintainer.

## 1. Find the correct source

| PR | Head branch | Base | Review | Windows | Linux |
| --- | --- | --- | --- | --- | --- |
| [#13](https://github.com/gargieesingh/digipen/pull/13) | `test/linux-regression-baseline` | `main` | Open for review | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51824442264) | No Linux job |
| [#14](https://github.com/gargieesingh/digipen/pull/14) | `feat/linux-session-boundary` | #13 | Open for review | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825097841) | No Linux job |
| [#15](https://github.com/gargieesingh/digipen/pull/15) | `feat/linux-x11-input` | #14 | Draft | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825331938) | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51825332013) |
| [#16](https://github.com/gargieesingh/digipen/pull/16) | `feat/linux-overlay-validation` | #15 | Draft | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51834244741) | [Failed, transparency](https://github.com/gargieesingh/digipen/actions/runs/51834244690) |
| [#17](https://github.com/gargieesingh/digipen/pull/17) | `feat/linux-preview-packages` | #16 | Draft | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51832094186) | [Failed, old test](https://github.com/gargieesingh/digipen/actions/runs/51832094166) |
| [#18](https://github.com/gargieesingh/digipen/pull/18) | `feat/linux-diagnostics` | #17 | Draft | [Passed](https://github.com/gargieesingh/digipen/actions/runs/51832116081) | [Failed, old test](https://github.com/gargieesingh/digipen/actions/runs/51832116055) |

These are the **code revisions preceding this documentation update**. The document's own commit changes the tip of #18. A workflow run number, PR number and numeric Actions run ID identify different things.

```text
main  3c5d5d29f07aadae85081b77c41c11752469262e
#13   963cd44c589cd1956a1f4af623cc5cb0a27d9059
#14   68318a82987ee1ad90e8f700821bf7b1bf993ab6
#15   ca26f9fdcc7e65015f2586a077425fe3368cdb7c
#16   0499b4a77c19d632dcbe650a3bc44eaee9efa55a
#17   91be2d4bbe0df41a145083f23d90d41846cc3c28
#18   ac7f4aad7ae8077e9ae6c343042d308186cf1fa5
```

- The six PRs are stacked. Each PR compares against the preceding branch. Only #13 targets main directly. The latest branch number does not guarantee the latest code in every file.
- #17 and #16 diverged at `3fb5631a1f4eec137ba6911135985344c3e21a04`. At this checkpoint #17 has five commits of its own and lacks four commits from #16. #18 inherits that older X11 code through #17. Its diagnostic code and support documents are newer. Use #16 for overlay development and #18 for the latest handoff.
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

Use the following file map. Native paths below are relative to `apps/desktop/src-tauri/src/` unless specified. Open the files at the correct branch. For example, [the overlay code at #16's checkpoint](https://github.com/gargieesingh/digipen/blob/0499b4a77c19d632dcbe650a3bc44eaee9efa55a/apps/desktop/src-tauri/src/platform/linux/x11.rs) is newer than the code next to this document.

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
| [51831549433](https://github.com/gargieesingh/digipen/actions/runs/51831549433) and [51832066932](https://github.com/gargieesingh/digipen/actions/runs/51832066932) | Rust tests failed to compile. X11 Rectangle lacked PartialEq, then a local variable shadowed the input ToolbarRect, producing E0308. | Compare individual fields using a distinct output variable. Corrected in #16. The old E0308 failure is still present in the recorded #17 and #18 runs. |
| [51833003815](https://github.com/gargieesingh/digipen/actions/runs/51833003815) | Unit checks passed. A test application underneath the overlay did not receive the click. | Added a baseline click before launching DigiPen, frame checks and map-event handling. See commits `c2cb731` and `0499b4a`. |
| [Linux run #19, job 160249910221](https://github.com/gargieesingh/digipen/actions/runs/51834244690/job/160249910221) | Step 14, Exercise real X11 overlays, timed out on the visual comparison. | Current blocker at this checkpoint. Initial click-through succeeded in this run. Visual cause is still unknown. |

### Run #19, exact evidence

At [the failing check](https://github.com/gargieesingh/digipen/blob/0499b4a77c19d632dcbe650a3bc44eaee9efa55a/tests/linux/x11_smoke.py#L126-L161), the script starts `xcompmgr -a`, creates a white test application, clicks it, and saves raw bytes for screen point (640, 400). It launches the real debug binary on Xvfb with Openbox, waits for the overlay, checks its input shape and verifies the toolbar starts hidden. It then clicks the same point and checks that the underlying test application received a button press. Only then does it run the failing visual comparison.

```text
tests/linux/x11_smoke.py, line 157, in main
AssertionError: Timed out waiting for transparent overlay renders the same underlying pixel
```

- Passed on this revision: 104 ink-engine tests, 4 desktop tests, Rust formatting, 69 Rust tests, Linux Clippy, debug build, refusal of non-composited startup, probe click before launch and initial click-through after launch. The test reached line 157, so the preceding assertions ran. The combined success print comes later and was never reached.
- Unproven: the visual difference's size, colour, duration beyond the timeout, whether the user would see an opaque window and whether the issue occurs on Mint. No screenshot or expected/observed sample was recorded in this revision.
- Never reached in run #19: three manual draw/Escape cycles, toolbar stacking and close, reopening, emergency quit and compositor-loss recovery. Do not report these as passing. Physical pen validation is outside XTEST coverage.
- [Windows build #87](https://github.com/gargieesingh/digipen/actions/runs/51834244741) succeeded for the same #16 revision. This is build and automated-test evidence only.
- Run #19 took about 17m46s overall. Linux dependency installation consumed roughly 12m41s. The failed visual wait was about 20 seconds. Repeating the whole build without new evidence is expensive.

## 5. Next implementation, in order

### A. Reproduce without rebuilding on every edit

Use the verified latest #16 source in a clean Linux worktree. Start with the runner's Ubuntu 22.04 x86-64 environment. Use Node 22, pnpm 10.28.0 from the root package.json and stable Rust with rustfmt and Clippy. Use an isolated machine you control. The following commands are for Bash on Linux, from the repo root. Install packages only inside the disposable development environment. Never start this test against someone's real desktop. It sends global shortcuts and terminates its own compositor.

```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev libxdo-dev libssl-dev build-essential xvfb xauth xdotool openbox \
  xcompmgr dbus-x11 python3-xlib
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
timeout 180s xvfb-run -a -s '-screen 0 1280x800x24' \
  dbus-run-session -- /usr/bin/python3 -u tests/linux/x11_smoke.py \
  apps/desktop/src-tauri/target/debug/digipen
```

This command reproduces the old test at the recorded #16 tip. Run the current workflow command if the test interface has since changed. Keep using the OS Python interpreter for apt-installed Xlib and GTK modules. Do not run Python with assertions disabled. For GitHub-only work, see section D below.

### B. Establish an independent GTK control

Suggested first commit: `test(linux): add a GTK transparency control`. Proposed file: `tests/linux/x11_evidence.py` or an equivalent small helper. The interrupted draft was never saved as a repository file. Recreate only what is missing after checking the latest tree.

1. In a new isolated Xvfb session, start Openbox and the compositor and wait for actual window-manager and compositor ownership. Use the same resolution, root depth, GTK backend and WebKit graphics settings as the app test. Log the versions, screen depth and compositor arguments. Keep GDK_BACKEND=x11, XDG_SESSION_TYPE=x11 and the existing WEBKIT_DISABLE_DMABUF_RENDERER=1 baseline. Unset WAYLAND_DISPLAY and WAYLAND_SOCKET only inside the test session.
2. Draw three distinct opaque colour patches on the underlying test window. Proposed reference points in screen coordinates: (380,300), (640,400), (850,500). Proposed RGB values: #295DA8, #EEF4DA, #BE632C. Use the probe's translated origin to paint in its local coordinates. Check each point lands inside its patch. Verify the baseline colours and the baseline click before starting the transparent control. If this fails, fix the fixture first.
3. Launch only a small GTK3 RGBA window in a separate process, without Tauri or DigiPen. It should cover all three points. Clear it to alpha zero with Cairo's SOURCE operator, then draw a fully opaque magenta marker over the centre point. A correct capture must show both original outer colours and the magenta centre. If all points remain unchanged, a missing window or a bad capture path could have produced a false pass. Confirm the window is mapped and the process stays alive.
4. Compare the existing `xcompmgr -a` and the default client-side `xcompmgr -n` in separate fresh displays. Change only that variable. Record outcomes for both. The [xcompmgr manual](https://manpages.debian.org/bookworm/xcompmgr/xcompmgr.1.en.html) describes the modes. Treat -n as an experiment until evidence supports using it. Do not silently retry a failing test with different settings.
5. Run DigiPen on a fresh copy of the verified fixture without the marker. All three reference colours must remain visible and the probe must actually receive clicks. Require several stable readings after mapping. For stronger evidence, change one underlying patch while DigiPen is open and require that the new colour becomes visible too. An opaque or frozen overlay must fail.
6. If using Python GI and Pillow, add `python3-gi python3-gi-cairo gir1.2-gtk-3.0 python3-pil` to the relevant isolated runner jobs. Verify the imports before launching the test. Use the screen's visual masks, byte order, bits per pixel and stride to decode RGB, or assert a supported Xvfb format explicitly. A 24-bit image can occupy 32 bits per pixel. Save raw bytes as well as decoded RGB for diagnosis. A padding-byte difference is only a hypothesis until measured.

### C. Save evidence even when the test fails

Suggested commit: `test(linux): capture X11 failure evidence`.

- Capture only the CI-owned synthetic desktop. Do not add screenshot collection to the shipped application, normal user sessions or the compatibility diagnostics command. Use a dedicated output directory outside the temporary profile, e.g. `$RUNNER_TEMP/digipen-x11/<case>/`. Require an explicit test environment and isolate each compositor and debug/release case.
- Save `before.png`, `after-launch.png`, `failure.png` and, when reached, a toolbar/drawing screenshot. Include a small JSON report with sample coordinates, expected and actual RGB, raw pixel bytes, depth, alpha visual, geometry, scaling, stacking order, client/frame input regions, elapsed time, executable revision and failed assertion. Log each successful check separately.
- Copy the test app's stdout and stderr before removing the temporary profile. Avoid full environment dumps, credentials, unrelated user data or host screenshots. In the exception handler capture evidence **before** terminating windows. Preserve the original exception if screenshot capture fails. In a finally block stop child processes in reverse order, wait for exit, and close the X connection.
- Upload the explicit evidence directory with an artifact step using `if: always()` and a short retention period. Give each job and attempt a distinct name. Keep diagnostic uploads separate from installer uploads, which require successful tests. Do not use continue-on-error on release safety checks.
- Check the failure path deliberately with an opaque control in the isolated fixture. The visual assertion must reject it and the report must include the expected and observed colours. Keep a positive control as well.

### D. Make CI useful for diagnosis

Suggested commit: `ci(linux): separate display checks from application builds`. The current #16 workflow runs all work in one native job. #17 adds a dependent packages job. Preserve the existing Windows workflow and inspect required check names before renaming jobs.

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
- [ ] Independent GTK control and measurable negative control verified. Screenshots and colour measurements are available when a test fails.
- [ ] Non-compositing startup is refused. The actual overlay is visually transparent, the toolbar starts hidden and an underlying window receives clicks.
- [ ] Three Ctrl+Shift+D and Escape cycles capture clicks in draw mode and restore them afterwards. Toolbar stacks above ink. Close works and a fresh drawing session can be opened.
- [ ] Emergency exit and compositor loss both release the desktop. Startup and shutdown leave no hanging child processes.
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
- On #18, run `digipen --diagnostics` or use the tray's Copy compatibility diagnostics action. The CLI should report safe technical fields, session, compositor and input capabilities and hardware-test status without launching the overlay. Detected devices are candidates only. Keep compatibility diagnostics local and opt-in. The proposed CI screenshots are confined to the isolated synthetic display and are unrelated to this user-facing feature.
- Native Wayland and XWayland are excluded by the preview's session check. The research in [docs/linux/wayland-and-stores.md](docs/linux/wayland-and-stores.md) describes the next experiments. A transparent layer and a global shortcut do not by themselves provide background pen detection. Evaluate layer-shell on supported KDE/wlroots compositors, portal-authorized manual activation, release and revocation, and GNOME integration separately. Label limited manual mode honestly. Never request broad input access as a workaround.
- Keep Windows v1 available. A future v2.0-beta.1 X11 preview was proposed, with a GitHub beta before store submissions. No version bump or release has been approved. Flathub, Snap Store and AUR each need separate packaging, permissions, license/source and maintainer review. No store submission or public publication has been completed.

## 8. Leave the next handoff current

After each meaningful milestone update the date and timezone, base/head SHAs, PR and run links, first failing step, the exact observed evidence, remaining untested cases and next experiment. Separate committed work, local drafts and hypotheses. If a user asks for a status update, say what passed and what is still blocked in plain language. Avoid repeated progress messages while the same job is waiting.

**Copyable resume instruction for a new agent**

> Read this file completely. Verify the current private GitHub PRs and branch tips before editing. Start with the newest evidence for the X11 overlay on PR #16 or its successor. If transparency is still unexplained, implement the independent GTK control and isolated visual diagnostics in section 5 first. Reproduce the failure, make the smallest justified correction and verify both Windows and Linux. Propagate reviewed fixes through the dependent branches without dropping packaging or diagnostics. Update this handoff with evidence. Report which PRs are ready, what is untested and any genuine blocker. Leave main and public releases under maintainer control.
