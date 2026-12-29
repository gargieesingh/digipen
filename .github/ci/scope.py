"""Select checks conservatively. A deleted or renamed path matters too."""
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = "apps/desktop/src-tauri/"
SRC = ROOT + "src/"


# Frozen pre-migration rules for shadow comparisons only.
def classify(paths):
    targets = set()
    for path in paths:
        if path.startswith("docs/") or path.endswith(".md"):
            continue
        if path in {SRC + name for name in (
            "platform/windows.rs", "input/windows.rs", "input/raw_input.rs"
        )}:
            targets.add("windows")
        elif path == SRC + "input/linux/devices.rs":
            # Included in non-Linux unit tests by input/mod.rs.
            targets.update(("windows", "linux"))
        elif path.startswith(("experiments/wayland/", "experiments/stores/", "tests/linux/", SRC + "platform/linux/", SRC + "input/linux/")) or path in (
            SRC + "platform/linux.rs", ROOT + "tauri.linux.conf.json"
        ):
            targets.add("linux")
        else:
            targets.update(("windows", "linux"))
    return targets


def packaging(paths):
    return any(path.startswith((".github/workflows/", "experiments/stores/")) or path in {
        ".github/ci/scope.py", "tests/linux/install.sh",
        ROOT + "tauri.conf.json", ROOT + "tauri.linux.conf.json",
        ROOT + "tauri.windows.conf.json",
    } for path in paths)


STORES = {"flatpak", "snap", "arch"}
LINUX = {"overlays", "wayland"}
BOTH = LINUX | {"windows"}
FULL = BOTH | STORES | {"installer", "install", "gnome"}
PREREQUISITES = {
    "installer": {"windows"},
    "overlays": {"display", "native", "frontend"},
    "wayland": {"native", "frontend"},
    "packages": {"overlays"},
    "install": {"packages"},
    **{kind: {"packages"} for kind in STORES},
}
RECIPES = {
    "experiments/stores/flatpak.json.in": "flatpak",
    "experiments/stores/snapcraft.yaml.in": "snap",
    "experiments/stores/PKGBUILD.in": "arch",
}


def expand(requested):
    jobs = set(requested)
    queue = list(jobs)
    while queue:
        for job in PREREQUISITES.get(queue.pop(), set()) - jobs:
            jobs.add(job)
            queue.append(job)
    return jobs


def affected(path):
    if path.startswith("apps/web/") or path == ".github/workflows/web.yml":
        return set(), "standalone website"
    if path.startswith(".github/releases/"):
        return FULL, "release control"
    if path.startswith("docs/") or path.endswith(".md"):
        return set(), "documentation"
    if path.startswith(("integrations/gnome/", "tests/gnome/")) or path == ".github/workflows/gnome.yml":
        return {"gnome"}, "isolated GNOME"
    if path in RECIPES:
        return {RECIPES[path]}, "individual recipe"
    if path.startswith("experiments/stores/"):
        return STORES | {"display"}, "shared staging and fixtures"
    if path == "tests/linux/install.sh":
        return {"install"}, "clean installs"
    if path in {ROOT + "tauri.linux.conf.json", ".github/workflows/linux.yml"}:
        return LINUX | STORES | {"install", "gnome"}, "Linux packaging"
    if path in {ROOT + "tauri.windows.conf.json", ".github/workflows/windows.yml"}:
        return {"installer"}, "Windows packaging"
    if path in {SRC + p for p in ("platform/windows.rs", "input/windows.rs", "input/raw_input.rs")}:
        return {"windows"}, "Windows hooks"
    if path == SRC + "input/linux/devices.rs":
        return BOTH, "also imported by Windows tests"
    if path == "experiments/wayland/smoke.sh":
        return {"wayland"}, "Wayland smoke harness"
    if path.startswith("experiments/wayland/") or path == SRC + "wayland.rs":
        return {"wayland"}, "embedded GTK sources"
    if path == "tests/linux/check_wayland_probe.py" or path == "tests/linux/wayland_probe.py":
        return {"display"}, "Wayland capability tests"
    if path.startswith(("tests/linux/", SRC + "platform/linux/", SRC + "input/linux/")):
        return {"overlays"}, "X11"
    if path == SRC + "platform/linux.rs":
        return LINUX, "Linux session detection"
    if path.startswith(("packages/ink-engine/src/", "apps/desktop/src/gnome/")):
        return BOTH | {"gnome"}, "shared ink and Shell consumers"
    if path.startswith(("packages/ink-engine/tests/",
                        "apps/desktop/src/", "apps/desktop/tests/", SRC)):
        return BOTH, "shared runtime"
    return FULL, "unclassified, build or dependency change"


def plan(paths, event, mode, has_gnome):
    reasons = set()
    old = set()
    proposed = set()
    if not paths or event not in {"pull_request", "push"} or mode == "full":
        reasons.add("full validation or unavailable comparison")
        old.update(FULL)
        proposed.update(FULL)
    else:
        legacy = classify(paths)
        if "windows" in legacy:
            old.add("windows")
        if "linux" in legacy:
            old.update(LINUX)
        if event == "pull_request" and packaging(paths):
            if "windows" in legacy:
                old.add("installer")
            if "linux" in legacy:
                old.update(STORES | {"install"})
        for path in paths:
            jobs, reason = affected(path)
            reasons.add(reason)
            proposed.update(jobs)

    # Do not require optional GNOME files before the experiment lands.
    if not has_gnome:
        old.discard("gnome")
        proposed.discard("gnome")
    baseline, candidate = expand(old), expand(proposed)
    selected = candidate if mode == "selective" else baseline | candidate
    return baseline, candidate, selected, reasons


def changes(event):
    if event == "pull_request":
        base = "HEAD^1"
        # A detached head instead of GitHub's merge commit must not narrow scope.
        if subprocess.call(["git", "rev-parse", "--verify", "HEAD^2"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL):
            return None
    elif event == "push" and os.getenv("GITHUB_REF") == "refs/heads/main":
        base = os.getenv("BEFORE")
        if not base:
            return None
    else:
        return None
    try:
        raw = subprocess.check_output(
            ["git", "diff", "--no-renames", "--name-only", "-z", base, "HEAD", "--"]
        )
    except subprocess.CalledProcessError:
        print("::warning::Diff unavailable. Selecting all checks.")
        return None
    return os.fsdecode(raw).split("\0")[:-1]


def main():
    event = os.environ["GITHUB_EVENT_NAME"]
    mode = os.getenv("CI_MODE") or "selective"
    if mode not in {"shadow", "selective", "full"} or os.getenv("FORCE_FULL") == "true":
        mode = "full"
    paths = changes(event) if mode != "full" else None
    present = any(Path(p).exists() for p in ("integrations/gnome", "tests/gnome"))
    old, new, jobs, reasons = plan(paths, event, mode, present)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as report:
        print(f"## Test selection ({mode})", file=report)
        for title, values in [("Rules", reasons), ("Baseline", old), ("Proposed", new),
                              ("Would skip", old - new), ("Added", new - old), ("Running", jobs)]:
            print(f"- **{title}** {', '.join(sorted(values)) or 'none'}", file=report)
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print("plan=" + json.dumps(sorted(jobs)), file=output)
        print("formats=" + json.dumps(sorted(jobs & STORES)), file=output)


if __name__ == "__main__":
    if "--test" in sys.argv:
        import unittest
        unittest.main(module="test_scope", argv=[sys.argv[0]])
    else:
        main()
