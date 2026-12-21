import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from stage import APP, generate, verify


class TestStore(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.package = self.root / "test.deb"
        self.package.write_bytes(b"fixture")
        self.sha = hashlib.sha256(b"fixture").hexdigest()

    def test_validation(self):
        verify(self.package, self.sha, "1.2.3", "amd64")
        for sha, version, arch in [
            ("bad", "1.0.0", "amd64"),
            (self.sha, "1.0.0;cmd", "amd64"),
            (self.sha, "1.0.0", "arm64"),
        ]:
            with self.assertRaises(ValueError):
                verify(self.package, sha, version, arch)

    def test_staging(self):
        out = self.root / "preview"
        args = out, self.package, "1.2.3", self.sha, self.package, self.package
        generate(*args)
        manifest = json.loads((out / "flatpak" / (APP + ".json")).read_text())
        self.assertIn("--socket=x11", manifest["finish-args"])
        self.assertNotIn("--socket=wayland", manifest["finish-args"])
        self.assertIn(self.sha, (out / "arch/PKGBUILD").read_text())
        self.assertIn("1.2.3", (out / "snap/snap/snapcraft.yaml").read_text())
        with self.assertRaises(FileExistsError):
            generate(*args)


if __name__ == "__main__":
    unittest.main()
