#!/usr/bin/env bash
set -euo pipefail
# Only run inside a disposable Fedora container, never a user's Shell session.
test -f /.dockerenv
if [[ $(id -u) == 0 ]]; then
  dnf -y install python3-dbusmock gnome-shell dbus-daemon mesa-dri-drivers glib2 gsettings-desktop-schemas
  # Shell's time limits manager needs a system bus even in a headless session.
  # Keep it inside the disposable container. Never mount the host's bus.
  mkdir -p /run/dbus
  dbus-uuidgen --ensure=/etc/machine-id
  dbus-daemon --system --fork --nopidfile
  # No systemd PID 1 in Docker. Supply only the missing login manager.
  python3 -m dbusmock --system -t logind &
  timeout 15s gdbus wait --system org.freedesktop.login1
  useradd -m tester
  exec runuser -u tester -- dbus-run-session -- bash "$0" "$1"
fi
gnome-shell --version | grep -F "GNOME Shell $1."
export XDG_RUNTIME_DIR="$(mktemp -d)"
export XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=GNOME
export LIBGL_ALWAYS_SOFTWARE=1 GSETTINGS_BACKEND=keyfile
uuid=digipen-probe@gargieesingh.github.io
dest="$HOME/.local/share/gnome-shell/extensions/$uuid"
mkdir -p "$dest"
cp integrations/gnome/{dist/ink.js,renderer.js,toolbar.js,metadata.json} "$dest/"
cp integrations/gnome/extension.js "$dest/probe.js"
cp tests/gnome/probe.js "$dest/extension.js"
gsettings set org.gnome.shell enabled-extensions "['$uuid']"
gsettings set org.gnome.shell disable-user-extensions false
log="$XDG_RUNTIME_DIR/shell.log"
gnome-shell --wayland --headless --virtual-monitor=1024x768 --virtual-monitor=800x600 >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat "$log"' EXIT
for _ in {1..65}; do
  kill -0 "$pid"
  if grep -q DIGIPEN_GNOME_PROBE_OK "$log"; then
    if grep -E 'JS ERROR.*(digipen|probe.js)' "$log"; then exit 1; fi
    exit 0
  fi
  sleep 1
done
exit 1
