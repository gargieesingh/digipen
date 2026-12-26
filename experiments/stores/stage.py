"""Stage local X11 package experiments from a reviewed amd64 DigiPen deb."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

APP = "com.digipen.app"
HERE = Path(__file__).resolve().parent


def verify(package, checksum, version, arch):
    if arch != "amd64" or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected an amd64 package with a plain x.y.z version")
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    if checksum != digest:
        raise ValueError("Package checksum mismatch")


def generate(out, package, version, checksum, binary, icon):
    out.mkdir(parents=True, exist_ok=False)
    for kind in ("flatpak", "snap", "arch"):
        dest = out / kind
        dest.mkdir()
        if kind == "arch":
            shutil.copyfile(package, dest / "digipen.deb")
            template = (HERE / "PKGBUILD.in").read_text()
            (dest / "PKGBUILD").write_text(
                template.replace("@VERSION@", version).replace("@SHA256@", checksum)
            )
            continue
        payload = dest / "payload"
        payload.mkdir()
        shutil.copyfile(binary, payload / "digipen")
        (payload / "digipen").chmod(0o755)
        shutil.copyfile(icon, payload / "digipen.png")
        desktop = (HERE / "digipen.desktop").read_text()
        if kind == "flatpak":
            (payload / (APP + ".desktop")).write_text(desktop.replace("@ICON@", APP))
            manifest = json.loads((HERE / "flatpak.json.in").read_text())
            (dest / (APP + ".json")).write_text(json.dumps(manifest, indent=2))
        else:
            (dest / "snap").mkdir()
            (payload / "digipen.desktop").write_text(
                desktop.replace("@ICON@", "${SNAP}/digipen.png")
            )
            recipe = (HERE / "snapcraft.yaml.in").read_text()
            (dest / "snap/snapcraft.yaml").write_text(recipe.replace("@VERSION@", version))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("deb", type=Path)
    parser.add_argument("sha256")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    package = args.deb.resolve(strict=True)

    def field(key):
        return subprocess.check_output(["dpkg-deb", "-f", package, key], text=True).strip()

    if hashlib.sha256(package.read_bytes()).hexdigest() != args.sha256:
        raise ValueError("Package checksum mismatch")
    version = field("Version")
    verify(package, args.sha256, version, field("Architecture"))
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        subprocess.run(["dpkg-deb", "-x", package, root], check=True)
        binary = root / "usr/bin/digipen"
        icons = list((root / "usr/share/icons/hicolor").glob("128x128/apps/*.png"))
        if len(icons) != 1 or not binary.is_file():
            raise ValueError("Missing DigiPen executable or ambiguous 128px icon")
        for item in [binary, *icons]:
            if not item.resolve().is_relative_to(root.resolve()):
                raise ValueError("Unexpected external symlink")
        generate(args.output, package, version, args.sha256, binary, icons[0])


if __name__ == "__main__":
    main()
