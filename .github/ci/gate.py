"""Fail if any planned job is missing, cancelled or skipped."""
import json
import os

from scope import FULL, STORES, expand


def check(plan, needs, platform):
    allowed = expand(FULL)
    if not isinstance(plan, list) or not set(plan) <= allowed or expand(plan) != set(plan):
        raise ValueError("Invalid plan")
    selected = set(plan)
    required = {"changes"}
    if platform == "windows":
        if "windows" in selected:
            required.add("build")
        if "installer" in selected and needs["build"]["outputs"].get("uploaded") != "success":
            raise ValueError("Installer upload missing")
    else:
        required.update(selected - STORES - {"windows", "installer"})
        if selected & STORES:
            required.add("local-packages")
    for name in required | set(needs):
        expected = "success" if name in required else "skipped"
        if needs.get(name, {}).get("result") != expected:
            raise ValueError(f"{name} expected {expected}")


if __name__ == "__main__":
    check(json.loads(os.environ["PLAN"]), json.loads(os.environ["RESULTS"]), os.environ["PLATFORM"])
