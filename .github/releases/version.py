"""Prepare or validate a stable release from the repository root."""
import json
import re
import sys
import tomllib
from pathlib import Path

BASE = Path("apps/desktop")
NATIVE = BASE / "src-tauri"
MARKER = Path(".github/releases/stable.txt")
CARGO = NATIVE / "Cargo.toml"
LOCK = NATIVE / "Cargo.lock"
README = Path("README.md")
JSON_FILES = [BASE / "package.json", NATIVE / "tauri.conf.json"]


def version():
    value = MARKER.read_text(encoding="utf8").strip()
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", value):
        raise ValueError("Expected a stable X.Y.Z version")
    packages = tomllib.loads(LOCK.read_text(encoding="utf8"))["package"]
    versions = [p["version"] for p in packages if p["name"] == "digipen"]
    versions.append(tomllib.loads(CARGO.read_text(encoding="utf8"))["package"]["version"])
    versions.extend(json.loads(p.read_text(encoding="utf8"))["version"] for p in JSON_FILES)
    if versions != [value] * 4:
        raise ValueError(f"Version mismatch: {value} vs {versions}")
    return value


def bump(part):
    old = version()
    numbers = list(map(int, old.split(".")))
    index = ["major", "minor", "patch"].index(part)
    numbers[index] += 1
    numbers[index + 1:] = [0] * (2 - index)
    new = ".".join(map(str, numbers))
    for path in [*JSON_FILES, CARGO, LOCK]:
        prefix = '"version": "' if path in JSON_FILES else 'name = "digipen"\nversion = "'
        text = path.read_text(encoding="utf8")
        if prefix + old + '"' not in text:
            raise ValueError(f"Unexpected version field in {path}")
        path.write_text(text.replace(prefix + old + '"', prefix + new + '"', 1),
                        encoding="utf8", newline="\n")
    # Direct installer links only. Other mentions of a version are history.
    links = rf"(/releases/download/v){re.escape(old)}(/DigiPen[_-]){re.escape(old)}(?=[_-])"
    text, count = re.subn(links, rf"\g<1>{new}\g<2>{new}", README.read_text(encoding="utf8"))
    if not count:
        raise ValueError("No installer links found in README.md")
    README.write_text(text, encoding="utf8", newline="\n")
    MARKER.write_text(new + "\n", newline="\n")
    return version()


if __name__ == "__main__":
    print(bump(sys.argv[1]) if len(sys.argv) > 1 else version())
