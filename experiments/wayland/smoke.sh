#!/usr/bin/env bash
# Launch an isolated headless Sway session. No input is sent to the host desktop.
set -euo pipefail
cd "$(dirname "$0")"
test "$(id -u)" != 0
for tool in sway grim xdotool xvfb-run dbus-run-session python3; do command -v "$tool" >/dev/null; done
if [[ "${1:-}" != --private ]]; then
  runtime=$(mktemp -d)
  trap 'rm -rf -- "$runtime"' EXIT
  unset SWAYSOCK DISPLAY WAYLAND_DISPLAY WAYLAND_SOCKET
  export XDG_RUNTIME_DIR="$runtime" WLR_BACKENDS=x11 WLR_X11_OUTPUTS=1 WLR_RENDERER=pixman
  export WLR_LIBINPUT_NO_DEVICES=1 XDG_SESSION_TYPE=wayland
  # Give Sway an actual pointer seat on a private X display. The app still
  # speaks native Wayland and Xwayland stays disabled.
  touch "$runtime/Xauthority"
  timeout 60s xvfb-run -f "$runtime/Xauthority" -a -s "-screen 0 1024x768x24" dbus-run-session -- bash ./smoke.sh --private
  exit
fi
[[ "$WLR_BACKENDS" == x11 && -z "${SWAYSOCK:-}" && -z "${WAYLAND_DISPLAY:-}" ]]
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
swaymsg -t get_seats
swaymsg -t get_outputs
# Deliver real motion events during a button grab. Sway IPC "cursor set"
# warps the pointer but need not dispatch a drag to the focused client.
private_display=$DISPLAY
[[ "$XAUTHORITY" == "$XDG_RUNTIME_DIR/Xauthority" && -f "$XAUTHORITY" ]]
unset DISPLAY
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

# Only drive the private compositor created above.
export WEBKIT_DISABLE_DMABUF_RENDERER=1
"$DIGIPEN_BINARY" --shared-ink &
app=$!
sleep 5
kill -0 "$app"
capture() {
  sleep .4
  grim "$XDG_RUNTIME_DIR/$1.png"
}
cursor() {
  case "$1" in
    set) DISPLAY="$private_display" xdotool mousemove "$2" "$3" ;;
    press) DISPLAY="$private_display" xdotool mousedown 1 ;;
    release) DISPLAY="$private_display" xdotool mouseup 1 ;;
    *) exit 2 ;;
  esac
  sleep .08
}
click() {
  cursor set "$1" "$2"
  cursor press button1
  cursor release button1
}
capture shared
click 35 24
capture active
cursor set 160 180
cursor press button1
cursor set 205 200
cursor set 250 220
capture live
cursor release button1
capture pen
click 245 24
capture undone
click 105 24
capture redone
click 315 24
# Preserve the ink preceding a drag into the protected toolbar, exactly once.
cursor set 140 270
cursor press button1
cursor set 140 160
cursor set 140 60
cursor release button1
capture interrupted
click 245 24
capture recovered
click 125 70
click 210 70
cursor set 420 220
cursor press button1
cursor set 520 320
cursor set 620 420
cursor release button1
capture diamond
click 245 24
capture empty
click 35 24
capture idle
python3 - <<'PY'
from PIL import Image, ImageChops
import os
from pathlib import Path
root = Path(os.environ["XDG_RUNTIME_DIR"])
def image(name):
    return Image.open(root / (name + ".png")).convert("RGB")
before = image("before")
for name in ("shared", "active", "live", "pen", "undone", "idle"):
    frame = image(name)
    print(name, ImageChops.difference(before, frame).getbbox(), frame.getpixel((5, 5)))
if not ImageChops.difference(image("shared"), image("active")).crop((0, 0, 70, 48)).getbbox():
    raise SystemExit("Draw button did not activate")
for name in ("shared", "undone", "empty", "recovered", "idle"):
    box = ImageChops.difference(before, image(name)).getbbox()
    height = 92 if name in ("empty", "undone", "recovered") else 48
    if not box or box[2] > 420 or box[3] > height:
        raise SystemExit(f"{name}: expected only toolbar, got {box}")
for name in ("live", "pen"):
    diff = ImageChops.difference(before, image(name))
    for x, y in ((165, 182), (205, 200), (238, 215)):
        if not diff.crop((x - 10, y - 10, x + 10, y + 10)).getbbox():
            raise SystemExit(f"{name}: missing continuous stroke near {x},{y}")
if ImageChops.difference(image("pen"), image("redone")).crop((0, 92, 800, 600)).getbbox():
    raise SystemExit("Redo changed the stroke")
prefix = ImageChops.difference(image("interrupted"), before)
if not prefix.crop((130, 180, 150, 245)).getbbox():
    raise SystemExit("Crossing the toolbar discarded the safe part of a stroke")
shape = ImageChops.difference(image("diamond"), before)
if not shape.crop((500, 300, 540, 340)).getbbox() or shape.crop((421, 221, 441, 241)).getbbox():
    raise SystemExit("Expected a filled diamond with transparent corners")
PY
click 385 24
for _ in {1..30}; do
  if ! kill -0 "$app" 2>/dev/null; then break; fi
  sleep .1
done
if kill -0 "$app" 2>/dev/null; then
  kill "$app"
  exit 1
fi
wait "$app"
# The EXIT trap stops only the Sway process started by this test.
# An IPC exit request can close its own socket before returning a reply.
echo "Verified DigiPen toolbar and transparent Wayland background."
