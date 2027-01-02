# Desktop updates

## User experience

DigiPen 1.0.0 has no updater. Install a newer, updater-enabled build once. On Windows and X11, open the tray menu and choose **Update DigiPen** for an immediate check. The installer may request operating system permission. Save a screenshot of annotations you need to keep before accepting a restart.

A release build with an embedded public key checks after 30 seconds and every 24 hours while running. Drawing delays a scheduled check by ten minutes. If drawing starts during download, DigiPen defers the prompt. Choosing No keeps the app running. The next check fetches the installer again. Automatic failures are quiet. A manual failure offers the official release page.

The app uses Tauri's updater to check versions and verify downloaded signatures. It requests the public GitHub latest release manifest over HTTPS. It does not use a user's GitHub credentials. Update requests are separate from analytics. Usage and crash reports require both a configured Sentry build and explicit `telemetryOptIn: true` in the app's settings JSON. The old default-on flag is ignored.

## Release setup

1. Install workspace dependencies from the repository root. On a trusted machine, outside the checkout, choose a secure key storage location. Run `pnpm --filter @digipen/desktop exec tauri signer generate -w /absolute/private/path/digipen.key` with an appropriate absolute path and a strong password. Back up the key and password separately. Never paste the private key into an issue or chat.
2. Under GitHub Actions repository settings, create the **variable** `DIGIPEN_UPDATE_PUBLIC_KEY` with the public .pub file contents. Set **secrets** `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` to the private file contents and password. Preserve this key pair across releases. Losing it can force another manual upgrade.
3. In Actions, run **Prepare desktop release** on main and choose patch, minor or major. It updates the stable version marker, desktop package, Tauri config, Cargo manifest, lockfile and README download links together. The website needs no edit: it links to the latest published release and falls back to the desktop package version. README links work once publication finishes. If GitHub disallows bot PR creation, use the compare link in the run summary. Approve checks for bot-created PRs when GitHub requests it. Alternatively, run `python .github/releases/version.py patch` on a fresh release branch with Python 3.11+ and submit the changed files together.
4. Review the version changes and test the Windows artifact. **Merging a PR changing `.github/releases/stable.txt` authorizes publication.** Routine feature merges do not publish. The release workflow repeats the full checks and signs the final installers. Missing keys or signature mismatches stop publication.
5. The workflow creates a draft for the merged commit, publishes it as latest and downloads the feed and all four installers anonymously. It checks the downloaded bytes against the verified originals. If verification fails after publication, inspect the release immediately. Check the latest pointer and public availability. Never replace published files in place. Withdraw defective versions and prepare a higher version. If a build failed before creating a draft, rerun the failed jobs. Check for an existing draft before retrying a failed publication.

## Installed upgrade test

On disposable Windows runners the release job first uploads the production installer. It then builds two isolated test installers in the disposable checkout. The first uses a loopback feed, disposable public key, shortened startup delay and automated consent. The second is one patch higher. The test installs the first, starts it, and checks the replacement executable's version and restart. Test installers are never uploaded. This exercises installation and updater verification separately from the live GitHub endpoint. Check the real prompt and saved preferences on hardware too.

Run `python -B -m unittest discover -s .github/releases` and the native tests in [CONTRIBUTING.md](../CONTRIBUTING.md). CI exercises a disposable signing key.

See [Tauri updater documentation](https://v2.tauri.app/plugin/updater/) for key management and platform behavior.
