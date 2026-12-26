"""Select checks conservatively. A deleted or renamed path matters too."""
import os
import subprocess
import sys

ROOT = "apps/desktop/src-tauri/"
SRC = ROOT + "src/"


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


def select():
    event = os.environ["GITHUB_EVENT_NAME"]
    if os.getenv("GITHUB_WORKFLOW") == "Publish DigiPen v1.0.0" or event == "workflow_dispatch" or os.environ["GITHUB_REF"].startswith("refs/tags/"):
        return {"windows", "linux", "package"}
    # The default PR checkout is a merge commit. Compare its tree with the base.
    base = "HEAD^1" if event == "pull_request" else os.environ["BEFORE"]
    try:
        diff = subprocess.check_output(
            ["git", "diff", "--no-renames", "--name-only", "-z", base, "HEAD", "--"]
        )
    except subprocess.CalledProcessError:
        print("::warning::Comparison unavailable. Checking both platforms.")
        return {"windows", "linux"}
    paths = os.fsdecode(diff).split("\0")[:-1]
    selected = classify(paths)
    if event == "pull_request" and packaging(paths):
        selected.add("package")
    return selected


if __name__ == "__main__":
    if "--test" in sys.argv:
        both = {"windows", "linux"}
        linux = SRC + "platform/linux/x11.rs"
        windows = SRC + "input/windows.rs"
        assert not classify(["README.md", "docs/image.png"])
        assert classify([linux, "context.md"]) == {"linux"}
        assert classify([windows]) == {"windows"}
        assert classify([windows, linux]) == both
        assert classify([SRC + "input/linux/devices.rs"]) == both
        assert classify(["pnpm-lock.yaml", linux]) == both
        assert classify(["unrecognised"]) == both
        assert packaging(["tests/linux/install.sh"])
        assert not packaging([linux, windows, "README.md"])
    else:
        selected = select()
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            for platform in ("linux", "windows", "package"):
                print(f"{platform}={str(platform in selected).lower()}", file=output)
