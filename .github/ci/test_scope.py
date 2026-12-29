import os
import subprocess
import unittest
from unittest.mock import patch

from gate import check
from scope import BOTH, FULL, SRC, STORES, changes, expand, plan


class TestSelection(unittest.TestCase):
    def selected(self, *paths):
        return plan(paths, "pull_request", "selective", True)[2]

    def test_website(self):
        self.assertFalse(self.selected("apps/web/style.css", ".github/workflows/web.yml"))
        engine = "packages/ink-engine/src/editor.ts"
        self.assertEqual(self.selected(engine, "apps/web/main.js"), self.selected(engine))

    def test_pr22(self):
        paths = [
            ".github/workflows/gnome.yml",
            "context.md",
            "integrations/gnome/README.md",
            "integrations/gnome/extension.js",
            "integrations/gnome/metadata.json",
            "tests/gnome/probe.js",
            "tests/gnome/run.sh"
        ]
        old, new, actual, _ = plan(paths, "pull_request", "shadow", True)
        self.assertIn("installer", old)
        self.assertTrue(STORES <= old)
        self.assertEqual(new, {"gnome"})
        self.assertEqual(actual, old | new)
        self.assertEqual(self.selected(*paths), new)

    def test_shared_and_mixed(self):
        self.assertEqual(self.selected("packages/ink-engine/tests/pencil.test.ts"), expand(BOTH))
        win = SRC + "input/windows.rs"
        self.assertFalse(self.selected("README.md", "docs/image.png"))
        self.assertEqual(self.selected(win, "tests/gnome/run.sh"), {"windows", "gnome"})
        self.assertEqual(self.selected(SRC + "input/linux/devices.rs"), expand(BOTH))
        self.assertEqual(self.selected("packages/ink-engine/src/shapes.ts"), expand(BOTH | {"gnome"}))
        self.assertEqual(self.selected("experiments/wayland/ink.py"),
                         {"native", "frontend", "wayland"})
        self.assertEqual(self.selected("tests/gnome/run.sh", "Cargo.lock"), expand(FULL))
        self.assertEqual(self.selected(".github/releases/v1.0.0.md"), expand(FULL))

    def test_package_prerequisites(self):
        for recipe, kind in [("flatpak.json.in", "flatpak"), ("PKGBUILD.in", "arch"),
                             ("snapcraft.yaml.in", "snap")]:
            jobs = self.selected("experiments/stores/" + recipe)
            self.assertEqual(jobs & STORES, {kind})
            self.assertTrue({"packages", "native", "overlays"} <= jobs)
            self.assertNotIn("installer", jobs)
        self.assertTrue(STORES <= self.selected("experiments/stores/stage.py"))

    def test_full(self):
        for event in ("schedule", "workflow_dispatch", "merge_group", "other"):
            self.assertEqual(plan(["README.md"], event, "selective", True)[2], expand(FULL))
        self.assertEqual(self.selected(), expand(FULL))
        self.assertNotIn("gnome", plan(None, "push", "full", False)[2])
        self.assertEqual(plan(["README.md"], "push", "full", True)[2], expand(FULL))

    @patch.dict(os.environ, GITHUB_REF="refs/heads/main", BEFORE="abc")
    @patch("subprocess.check_output")
    def test_large_diff_and_deletions(self, diff):
        paths = ["docs/a b.md"] * 350 + [SRC + "input/windows.rs", "tests/linux/é.py"]
        diff.return_value = os.fsencode("\0".join(paths) + "\0")
        self.assertEqual(changes("push"), paths)
        self.assertIn("--no-renames", diff.call_args.args[0])
        diff.side_effect = subprocess.CalledProcessError(1, "git")
        self.assertIsNone(changes("push"))

    def test_gate_success_and_missing_upload(self):
        jobs = expand(FULL)
        needs = {name: {"result": "success"} for name in
                 (jobs - STORES - {"windows", "installer"}) | {"changes", "local-packages"}}
        check(sorted(jobs), needs, "linux")
        win = {"changes": {"result": "success"}, "build": {"result": "success", "outputs": {}}}
        with self.assertRaises(ValueError):
            check(sorted(jobs), win, "windows")
        win["build"]["outputs"]["uploaded"] = "success"
        check(sorted(jobs), win, "windows")

    def test_gate(self):
        needs = {"changes": {"result": "success"}, "native": {"result": "skipped"}}
        check([], needs, "linux")
        for state in ("skipped", "failure", "cancelled"):
            needs["native"]["result"] = state
            with self.assertRaises(ValueError):
                check(["native"], needs, "linux")
        for bad in (None, ["unknown"], ["packages"], ["wayland"]):
            with self.assertRaises(ValueError):
                check(bad, needs, "linux")
        with self.assertRaises(ValueError):
            check(["windows"], {"changes": {"result": "success"}}, "windows")
