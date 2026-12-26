# DigiPen CI routing

The two platform workflows keep their existing names. Each evaluates the same dependency map in .github/ci/scope.py. Two small routing jobs preserve independent manual runs. Check the summary for the old plan, proposed plan, reasons, additions and removals. A job labelled skipped is intentional only when excluded by the plan.

## Operating modes

The repository Actions variable DIGIPEN_CI_MODE accepts three values. Change it in Settings → Secrets and variables → Actions → Variables. Start a new run after changing it.

- selective (default) runs the affected checks and their prerequisites.
- shadow runs the union of the legacy and proposed jobs. Use this while changing the dependency map.
- full runs all applicable checks. Set this first if a missed dependency is suspected. Unknown mode values also run full checks.

The combined Full desktop regression workflow is manual and scheduled for Sundays at 02:23 UTC (07:53 IST). It has read-only repository permissions and does not publish. Platform dispatches run all checks on that platform. Release callers explicitly request full builds. Do not touch release request files or push tags to test selection.

## What fans out

| Input | Checks |
| --- | --- |
| Ordinary docs | Routing, tests of the router and result gates |
| GNOME experiment or its workflow | Fedora 44 and 45 Shell tests when the probe exists |
| Windows hooks | Windows build checks without NSIS |
| Linux X11 implementation | Linux native, frontend, display and overlays |
| Wayland implementation | Frontend including Python fixtures, native binary and headless Sway |
| Shared ink or UI and input/linux/devices.rs | Windows plus both Linux display paths |
| Individual store recipe | Only that store format plus its Linux package prerequisites |
| Common staging scripts | All three formats and prerequisites |
| Unrecognised input, missing diff, merge queue or shared CI | Full applicable validation |

The GNOME experiment was in open PR #22 at implementation time. It has its own workflow. If that PR lands unchanged, its standalone GNOME jobs can overlap the integrated matrix. Consolidate the standalone trigger when integrating that branch after checking required statuses. Do not claim GNOME coverage on main until the probe and tests exist. Once the shared model is imported there, add a dependency edge and a fixture in the same PR.

The store checks still need a deb from the existing Linux bundle builder, which also produces RPM and AppImage. Splitting that builder is a separate optimisation. No older binaries are substituted. Prior platform caches stay enabled. Only superseded PR runs are cancelled. Do not store secrets or signing material in caches.

## Safety and maintenance

Run `python3 .github/ci/scope.py --test`. Update affected(), PREREQUISITES and tests together. Test both sides of renames, mixed changes and unknown paths. Keep the legacy definitions frozen for shadow comparisons. Check the full PR diff against the first parent of GitHub's test merge, never just the newest commit. The stable windows-result and linux-result jobs check selected dependencies and the installer upload. Missing, cancelled or skipped required work fails the gate. Existing branch protection was not edited. Check repository rules before requiring these statuses or retiring previous ones.

Before rollout the file lists of PRs #10 through #22 were replayed locally against the new rules, not rebuilt. #22 loses unrelated platforms and packages, #20 retains the store checks without distro reinstallation, and #18 gains full validation for shared dependencies. Historical file lists are configuration examples, not evidence of a missing or passing runtime test.

After merge, inspect the first GNOME, docs, shared-engine and recipe changes. Compare runner minutes, wall time and failures to the full runs. If a regression escaped, switch to full, reproduce on the same revision, add a failing fixture, correct the graph and compare in shadow before returning to selective. Review scheduled failures rather than blindly rerunning them. No selector can infer a dependency that has never been declared.
