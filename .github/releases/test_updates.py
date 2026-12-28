import tempfile
import unittest
from pathlib import Path

from updates import manifest


class FeedTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for name in (
            "DigiPen_1.1.0_x64-setup.exe",
            "deb/DigiPen_1.1.0_amd64.deb",
            "rpm/DigiPen-1.1.0-1.x86_64.rpm",
            "appimage/DigiPen_1.1.0_amd64.AppImage",
        ):
            path = self.root / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(b"test")
            path.with_name(path.name + ".sig").write_text(path.name + "\n")

    def test_format_specific_urls_and_signatures(self):
        data = manifest(self.root, "v1.1.0")
        self.assertEqual(data["version"], "1.1.0")
        platforms = data["platforms"]
        for target, suffix in (
            ("windows-x86_64-nsis", ".exe"),
            ("linux-x86_64-deb", ".deb"),
            ("linux-x86_64-rpm", ".rpm"),
            ("linux-x86_64-appimage", ".AppImage"),
        ):
            asset = platforms[target]
            self.assertTrue(asset["url"].endswith(suffix))
            self.assertEqual(asset["url"].split("/")[-1], asset["signature"])

    def test_reject_ambiguous_missing_or_unsigned_packages(self):
        extra = self.root / "DigiPen_old.exe"
        extra.write_bytes(b"test")
        with self.assertRaises(ValueError):
            manifest(self.root, "v1.1.0")
        extra.unlink()
        signature = next(self.root.glob("*.sig"))
        signature.write_text("")
        with self.assertRaises(ValueError):
            manifest(self.root, "v1.1.0")
        signature.unlink()
        with self.assertRaises(FileNotFoundError):
            manifest(self.root, "v1.1.0")
        with self.assertRaises(ValueError):
            manifest(self.root, "v1.1.0-beta")
