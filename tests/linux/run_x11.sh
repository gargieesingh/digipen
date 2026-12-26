#!/usr/bin/env bash
# Only launch on a fresh, synthetic display. Never capture the invoking desktop.
set -euo pipefail
export DIGIPEN_X11_REPORT="${DIGIPEN_X11_REPORT:-$(mktemp -d)}"
echo "X11 test evidence: $DIGIPEN_X11_REPORT"
timeout 180s xvfb-run -a -s '-screen 0 1280x800x24' dbus-run-session -- \
    env DIGIPEN_XVFB=1 /usr/bin/python3 -u tests/linux/x11_smoke.py "$@"
