"""Build DigiPen's stable updater feed from the exact signed release files."""

import json
import re
import sys
from pathlib import Path

TARGETS = {
    "windows-x86_64-nsis": "*.exe",
    "linux-x86_64-appimage": "appimage/*.AppImage",
    "linux-x86_64-deb": "deb/*.deb",
    "linux-x86_64-rpm": "rpm/*.rpm",
}


def manifest(root, tag):
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        raise ValueError("Expected a stable vX.Y.Z tag")
    platforms = {}
    for target, pattern in TARGETS.items():
        files = list(root.glob(pattern))
        if len(files) != 1 or not files[0].stat().st_size:
            raise ValueError(f"Expected one nonempty {pattern} installer")
        file = files[0]
        if not re.fullmatch(r"DigiPen[-_][A-Za-z0-9._-]+", file.name):
            raise ValueError(f"Unexpected asset name: {file.name}")
        signature = file.with_name(file.name + ".sig").read_text().strip()
        if not signature:
            raise ValueError(f"Empty signature for {file.name}")
        platforms[target] = {
            "signature": signature,
            "url": f"https://github.com/gargieesingh/digipen/releases/download/{tag}/{file.name}",
        }
    return {"version": tag[1:], "platforms": platforms}


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    data = manifest(directory, sys.argv[2])
    (directory / "latest.json").write_text(json.dumps(data, indent=2) + "\n")
