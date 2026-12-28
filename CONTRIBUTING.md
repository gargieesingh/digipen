# Contributing to DigiPen

A useful contribution can be a reproducible bug, a clearer installation step, a tablet test or a code change. You can test the [released app](README.md#downloads) without a development environment.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Handle suspected vulnerabilities through [private reporting](SECURITY.md).

## Choose a starting point

- **Report a bug.** Search [existing issues](https://github.com/gargieesingh/digipen/issues) first. Include the exact build, desktop session and input device. For intermittent bugs, say how often they occur and what you did just before the first symptom.
- **Test hardware.** Try the [Linux checklist](LINUX_SUPPORT.md#test-checklist) or the Windows checks below. A result from one pen driver or compositor is useful even when it works.
- **Improve the docs.** Edit the relevant guide and preview it on GitHub. Check relative links, screenshots and rendered diagrams.
- **Propose a feature.** Describe a task someone struggles with and the smallest change that would help. Discuss changes spanning several platforms before investing in a large implementation.

## Prepare a branch

Fork the repository if your access permits it, then clone your fork. If you have write access you can clone the project directly. While the repository is private, cloning requires access.

```sh
git clone https://github.com/gargieesingh/digipen.git
cd digipen
git switch -c fix/pen-hover
```

Use your fork URL in the first command when working from a fork. Start from current `main` and choose a descriptive branch name.

## Run the smallest useful check

### Shared drawing code and frontend

Use a current Node.js 22.x release and pnpm 10.28.0, pinned in [package.json](package.json). Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter @digipen/ink-engine test
pnpm --filter @digipen/desktop test
```

These tests work without a pen tablet. For a TypeScript change, also run the workspace checks before opening your PR.

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
```

If formatting fails, run `pnpm exec prettier --write` with the paths you edited. Review the diff before committing.

### Desktop application

Install stable Rust with rustfmt and Clippy plus the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. On Windows, check for the MSVC C++ build tools, Windows SDK and WebView2. On Linux, compare the development libraries with the installation step in [Linux CI](.github/workflows/linux.yml).

Run `pnpm dev` at the root to start the native desktop app. Running Vite alone cannot exercise the tray, global input or click-through behavior. Use `pnpm build` when you need the installer for your host platform.

For native changes, run the following from the repository root.

```sh
pnpm --filter @digipen/desktop build
cd apps/desktop/src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
```

For the separate GNOME Shell trial, follow the [isolated account instructions](integrations/gnome/README.md). Identify your session as X11, KDE Wayland, Sway or GNOME when reporting Linux results.

## Verify the behavior you touched

| Change | Useful regression test |
| --- | --- |
| Pen activation on Windows | Alternate pen proximity and mouse movement several times. Confirm the toolbar stays clickable, ink stays visible and desktop clicks return. Close and reopen the toolbar. |
| Extended displays | Record monitor layout and scaling. Start on each display, draw across the seam in both directions and check alignment and undo. |
| Drawing tools | Connect two shapes, move one and undo. Check that laser trails fade without adding an undo step. |
| Overlay lifecycle | Leave drawing mode, then quit. Confirm the underlying app receives input and no invisible window blocks clicks. |

Use a blank document for recordings. Crop notifications, personal paths, account details and unrelated windows. If you lack a device or desktop session, list that gap in the PR so someone else can test it.

## Submit for review

1. Add a regression test where practical. Explain how the old behavior fails and what passes now.
2. Run `git diff --check` and review `git status --short`. Stage only the intended files. Keep generated bundles and local settings out of commits.
3. Commit the change and push the branch with `git push -u origin HEAD`.
4. Open a pull request against **gargieesingh/digipen → main**. Check the base branch and **Files changed**, especially if you built on another PR.
5. Fill in the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Include test results, limitations and screenshots for visible changes. CI selects checks by affected paths and dependencies. A skipped job is not a passing hardware test.

If you use a coding agent, point it to [AGENTS.md](AGENTS.md). Review its output yourself and explain any assumptions that affect the change.

By submitting a contribution, you agree to make it available under the project's [MIT License](LICENSE). Only submit material you have permission to contribute.
