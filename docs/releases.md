# Building and reviewing DigiPen previews

## What runs

Each platform first runs a small change detector. PRs compare the proposed merge with its base. Main pushes compare the previous and new commits. A missing comparison defaults to both platforms.

| Change | Checks |
| --- | --- |
| Only Markdown or docs/ | Routing only |
| Windows hooks, raw input or Windows platform implementation | Windows |
| Linux input, platform, tests or Linux bundle config | Linux |
| Shared device classifier, frontend, dependency, mixed or unknown changes | Both |
| PR changing workflows, routing, installer test or Tauri bundle config | Include installers on affected platforms |
| Manual run | Selected platform with installers |
| Matching version tag | Both platforms with installers, then a draft |

Windows retains lint, types, tests and frontend build. Linux retains native tests, GTK controls and real debug X11 overlay tests. The temporary debug executable is for CI only. Packaging adds a release X11 run and package inspection. The install matrix installs the deb on Ubuntu 24.04 and Debian 12 and the rpm on Fedora 44. It runs diagnostics without a desktop as a non-root user. Check each job before using its artifacts. A container cannot prove a physical pen works.

## Produce a candidate

1. In Actions choose Windows build or Linux native checks, Run workflow, and the reviewed branch. Use the same commit for both. Download DigiPen-windows-installer and DigiPen-linux-x11-preview-amd64 after all jobs pass.
2. Record the commit, OS, session, tablet and driver, install and uninstall results, and any failures in the PR. Follow [the Linux checklist](../LINUX_SUPPORT.md) on Mint Cinnamon X11 with a physical tablet. On Windows repeat pen proximity, ink, mouse pass-through and pen return ten times. Confirm toolbar access, clear and close after reopening, shortcuts, sleep/resume and uninstall. Keep a known working Windows installer.
3. Only after approval, align Cargo, lockfile and Tauri versions in a reviewed commit. Push a new unique v-prefixed version tag on that commit. Never move an existing tag. A version mismatch stops the draft workflow.
4. Review the draft prerelease and its notes. Download all four assets and SHA256SUMS into one directory and run `sha256sum -c SHA256SUMS` on Linux. On Windows compare `Get-FileHash .\installer.exe -Algorithm SHA256` with the listed hash using the actual filename. Checksums detect corruption. Review signing and distribution rights separately.
5. Keep the draft private pending approval. If verification fails, retain the previous release and fix forward with a fresh version. See [store and Wayland requirements](linux/wayland-and-stores.md).
