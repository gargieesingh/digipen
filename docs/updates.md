# Desktop updates

## User experience

DigiPen 1.0.0 has no updater. Install a newer, updater-enabled build once. On Windows and X11, open the tray menu and choose **Update DigiPen** for an immediate check. The installer may request operating system permission. Save a screenshot of annotations you need to keep before accepting a restart.

A release build with an embedded public key checks after 30 seconds and every 24 hours while running. Drawing delays a scheduled check by ten minutes. If drawing starts during download, DigiPen defers the prompt. Choosing No keeps the app running. The next check fetches the installer again. Automatic failures are quiet. A manual failure offers the official release page.

The app uses Tauri's updater to check versions and verify downloaded signatures. It requests the public GitHub latest release manifest over HTTPS. It does not use a user's GitHub credentials. Update requests are separate from analytics. Usage and crash reports require both a configured Sentry build and explicit `telemetryOptIn: true` in the app's settings JSON. The old default-on flag is ignored.

## Release setup

1. Install workspace dependencies from the repository root. On a trusted machine, outside the checkout, choose a secure key storage location. Run `pnpm --filter @digipen/desktop exec tauri signer generate -w /absolute/private/path/digipen.key` with an appropriate absolute path and a strong password. Back up the key and password separately. Never paste the private key into an issue or chat.
2. Under GitHub Actions repository settings, create the **variable** `DIGIPEN_UPDATE_PUBLIC_KEY` with the public .pub file contents. Set **secrets** `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` to the private file contents and password. Preserve this key pair across releases. Losing it can force another manual upgrade.
3. Restrict release tags to trusted maintainers. Bump the desktop version in Cargo.toml, Cargo.lock and tauri.conf.json together. A matching vX.Y.Z tag runs the release workflow. Without a configured public key, the workflow creates a manual-only draft without latest.json. Never promote that draft as the latest stable update. With a public key set, missing or invalid signing credentials fail the signing step. The signing step uses only the final installer files. Neither PRs nor desktop builds need the private key.
4. Review the draft, its checksums and latest.json. Check the Windows NSIS, Linux AppImage, Debian and RPM URLs against the attached files. The manifest contains each installer's signature. Do not replace an installer after signing.
5. Only a reviewed, published **stable release marked latest** is eligible. Drafts and prereleases stay out of the stable channel. Verify that the manifest and files are readable without authentication before announcing automatic updates. The default endpoint is `https://github.com/gargieesingh/digipen/releases/latest/download/latest.json`. While the repository is private, unattended downloads from it will fail. Do not embed a GitHub token in the application.

## Verification before rollout

Run `python -B -m unittest discover -s .github/releases` and the native tests in [CONTRIBUTING.md](../CONTRIBUTING.md). CI exercises a disposable signing key. Those checks do not prove an installed upgrade.

Use an isolated test repository and disposable machines. For test builds only, point the endpoint, allowed download path and manifest generator at the test repository. Use a separate key. Install version A then publish version B there.

- Check a current build, offline startup, duplicate clicks and manual fallback. The tray must remain usable.
- On each package format, confirm the correct installer is selected. Cancel and retry, then accept and verify version B launches once and retains pressure and smoothing preferences.
- Start drawing during a download. No automatic restart should occur. Try an altered installer in the test release and verify installation is refused.
- Verify toolbar Clear All and undo still work. The tray should contain Update DigiPen and Quit, with no Hide ink, Clear all or reporting toggle.
- If a release is defective, withdraw it and publish a corrected higher version. Never overwrite a signed asset in place.

See [Tauri updater documentation](https://v2.tauri.app/plugin/updater/) for key management and platform behavior.
