# Reporting a security issue

DigiPen handles desktop input, transparent windows and local settings. Please report suspected security problems privately, including unintended capture of private input, unauthorised access through native commands or a suspected compromised installer.

## Where to report

1. Open the repository's [Security tab](https://github.com/gargieesingh/digipen/security). If **Report a vulnerability** is available, use it to submit a private report.
2. Otherwise, use an existing private channel with the maintainer or a private contact listed on the [owner's profile](https://github.com/gargieesingh). If you cannot establish contact, request a private reporting channel without describing the vulnerability.

Keep sensitive details out of public issues, pull requests, CI logs and shared recordings. If you are unsure whether a bug exposes private information, start privately.

## What to include

- Version or commit, operating system, desktop session and installation source.
- Expected behavior, observed behavior and who could be affected.
- Minimal reproduction steps using a test account and synthetic data.
- For suspected installer tampering, the asset name, download URL and observed checksum.

Remove credentials, personal documents and unrelated desktop content. Do not send a full memory dump or a recording of actual keyboard input.

## Triage

Maintainers should reproduce the problem in isolation, identify affected releases, agree on a fix and regression test, then coordinate disclosure with the reporter. Include affected builds and update instructions in the advisory. Report the exact version even for a preview or experimental integration.
