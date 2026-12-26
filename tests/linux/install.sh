#!/usr/bin/env bash
# Run inside a disposable container only. Never mount a desktop or input device.
set -euo pipefail
test -f /.dockerenv
source /etc/os-release
case "$ID" in
  ubuntu|debian)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update
    apt-get install -y --no-install-recommends /packages/deb/*.deb python3
    ;;
  fedora)
    dnf install -y /packages/rpm/*.rpm python3
    ;;
  *) exit 2 ;;
esac
command -v digipen
# Drop privileges before invoking the installed app. No X server is needed.
python3 - <<'PY'
import json
import subprocess

result = subprocess.run(
    ["digipen", "--diagnostics"], user="nobody", group=65534, extra_groups=[],
    env={"HOME": "/tmp", "PATH": "/usr/bin:/bin"}, stdout=subprocess.PIPE,
    timeout=20, check=True,
)
report = json.loads(result.stdout)
if not isinstance(report, dict) or not report:
    raise ValueError("Expected a non-empty compatibility report")
print("Installed DigiPen and read compatibility diagnostics")
PY
