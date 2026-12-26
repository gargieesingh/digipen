#!/usr/bin/env bash
# Disposable Ubuntu 24.04 CI runner. No store logins or uploads.
set -euo pipefail
debs=(packages/deb/*.deb)
test "${#debs[@]}" = 1
deb="${debs[0]}"
python3 experiments/stores/stage.py "$deb" "$(sha256sum "$deb" | cut -d' ' -f1)" stage
cd "stage/$1"
case "$1" in
  flatpak)
    sudo apt-get update
    sudo apt-get install -y flatpak flatpak-builder libxdo3 libayatana-appindicator3-1
    flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
    flatpak install -y --user flathub org.gnome.Platform//49 org.gnome.Sdk//49
    # The GNOME runtime lacks the Ubuntu tray and xdo libraries.
    mkdir -p payload/lib
    for lib in libxdo.so.3 libayatana-{appindicator3,indicator3,ido3-0.4}.so.* libdbusmenu-{glib,gtk3}.so.*; do
      for file in /usr/lib/x86_64-linux-gnu/$lib; do
        if test -f "$file"; then cp -L "$file" payload/lib/; fi
      done
    done
    flatpak-builder --user --install build com.digipen.app.json
    flatpak run com.digipen.app --diagnostics > report.json
    ;;
  snap)
    # Build directly only on a disposable GitHub-hosted core24-compatible VM.
    test "${RUNNER_ENVIRONMENT:-}" = github-hosted
    test "${GITHUB_ACTIONS:-}" = true
    source /etc/os-release
    test "$ID:$VERSION_ID" = ubuntu:24.04
    sudo snap install snapcraft --classic
    sudo /snap/bin/snapcraft pack --destructive-mode --output digipen.snap
    sudo snap install --dangerous ./*.snap
    snap run digipen-x11-preview.digipen --diagnostics > report.json
    ;;
  arch)
    docker run --rm -i -v "$PWD:/input:ro" archlinux:base-devel bash -se <<'ARCH'
set -eu
pacman -Syu --noconfirm --needed gtk3 webkit2gtk-4.1 libayatana-appindicator xdotool openssl
useradd -m builder
cp /input/{PKGBUILD,digipen.deb} /home/builder/
cd /home/builder
runuser -u builder -- makepkg --noconfirm
pacman -U --noconfirm ./*.pkg.tar.zst
runuser -u builder -- digipen --diagnostics
ARCH
    exit 0
    ;;
  *) exit 2 ;;
esac
python3 -c 'import json; assert json.load(open("report.json"))["session"]'
