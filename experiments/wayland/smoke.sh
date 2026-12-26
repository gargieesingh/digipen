#!/usr/bin/env bash
# Launch an isolated headless Sway session. No input is sent to the host desktop.
set -euo pipefail
cd "$(dirname "$0")"
test "$(id -u)" != 0
for tool in sway grim dbus-run-session python3; do command -v "$tool" >/dev/null; done
if [[ "${1:-}" != --private ]]; then
  runtime=$(mktemp -d)
  trap 'rm -rf -- "$runtime"' EXIT
  unset SWAYSOCK DISPLAY WAYLAND_DISPLAY WAYLAND_SOCKET
  export XDG_RUNTIME_DIR="$runtime" WLR_BACKENDS=headless WLR_RENDERER=pixman
  export WLR_LIBINPUT_NO_DEVICES=1 XDG_SESSION_TYPE=wayland
  timeout 40s dbus-run-session -- bash ./smoke.sh --private
  exit
fi
[[ "$WLR_BACKENDS" == headless && -z "${SWAYSOCK:-}" && -z "${WAYLAND_DISPLAY:-}" ]]
printf 'output * resolution 800x600\nxwayland disable\n' > "$XDG_RUNTIME_DIR/config"
sway -c "$XDG_RUNTIME_DIR/config" &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in {1..100}; do
  socket=$(find "$XDG_RUNTIME_DIR" -type s -name "sway-ipc.*.$server.sock" -print -quit)
  display=$(find "$XDG_RUNTIME_DIR" -type s -name 'wayland-*' -print -quit)
  if [[ -n "$socket" && -n "$display" ]]; then break; fi
  sleep .1
done
test -S "$socket"
test -S "$display"
export SWAYSOCK="$socket" WAYLAND_DISPLAY="${display##*/}"
sleep 1
grim "$XDG_RUNTIME_DIR/before.png"
"${DIGIPEN_BINARY:?Set DIGIPEN_BINARY to the absolute path of the built app}" &
app=$!
sleep 3
kill -0 "$app"
grim "$XDG_RUNTIME_DIR/after.png"
python3 - <<'PY'
from PIL import Image, ImageChops
import os
from pathlib import Path
root = Path(os.environ["XDG_RUNTIME_DIR"])
before, after = (Image.open(root / name).convert("RGB") for name in ("before.png", "after.png"))
box = ImageChops.difference(before, after).getbbox()
if not box or box[2] > 420 or box[3] > 48:
    raise SystemExit(f"Expected visible toolbar and transparent desktop, got {box}")
PY
kill "$app"
wait "$app" || true
# The EXIT trap stops only the Sway process started by this test.
# An IPC exit request can close its own socket before returning a reply.
echo "Verified DigiPen toolbar and transparent Wayland background."
