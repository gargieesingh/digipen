import os
import shutil
import tempfile
import unittest
from pathlib import Path

import version

ROOT = Path(__file__).resolve().parents[2]


class BumpTests(unittest.TestCase):
    def test_bump_updates_every_version_and_readme_link(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for path in [*version.JSON_FILES, version.CARGO, version.LOCK, version.MARKER, version.README]:
            target = Path(tmp.name) / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / path, target)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(tmp.name)
        old = version.version()
        before = version.README.read_text(encoding="utf8")
        new = version.bump("minor")
        after = version.README.read_text(encoding="utf8")
        self.assertNotIn(f"/download/v{old}/", after)
        self.assertEqual(after.count(f"/download/v{new}/DigiPen"), before.count("/releases/download/"))
        self.assertIn(f"/v{new}/DigiPen-{new}-1.x86_64.rpm", after)
        self.assertEqual(version.version(), new)


if __name__ == "__main__":
    unittest.main()
