"""Validate the signed bundle locally or verify all public downloads anonymously."""
import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

from updates import TARGETS, manifest

BASE = "https://github.com/gargieesingh/digipen/releases"


def fetch(url):
    with urlopen(url, timeout=90) as response:
        if response.status != 200 or not response.url.startswith("https://"):
            raise ValueError("Expected a public HTTPS asset")
        return response.read()


def verify(root, tag, public=False):
    expected = manifest(root, tag)
    data = (root / "latest.json").read_bytes()
    if json.loads(data) != expected:
        raise ValueError("Unexpected update feed")
    if public and fetch(f"{BASE}/latest/download/latest.json") != data:
        raise ValueError("Public update feed does not match the release")
    with tempfile.TemporaryDirectory() as directory:
        tmp = Path(directory)
        key = tmp / "public.key"
        key.write_bytes(base64.b64decode(os.environ["DIGIPEN_UPDATE_PUBLIC_KEY"].strip(), validate=True))
        for target, pattern in TARGETS.items():
            asset = next(root.glob(pattern))
            entry = expected["platforms"][target]
            if tag[1:] not in asset.name:
                raise ValueError("Wrong installer version")
            signature = tmp / "installer.sig"
            signature.write_bytes(base64.b64decode(entry["signature"], validate=True))
            subprocess.run(["minisign", "-V", "-p", key, "-m", asset, "-x", signature], check=True)
            if public:
                downloaded = hashlib.sha256(fetch(entry["url"])).digest()
                if downloaded != hashlib.sha256(asset.read_bytes()).digest():
                    raise ValueError(f"Download mismatch for {target}")
            print("Verified", target, asset.name)


if __name__ == "__main__":
    verify(Path(sys.argv[1]), sys.argv[2], "--public" in sys.argv)
