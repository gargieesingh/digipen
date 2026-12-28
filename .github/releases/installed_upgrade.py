"""Run after artifact upload, only on an isolated GitHub-hosted Windows runner."""
import functools
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

from version import NATIVE, version


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def tauri(*args):
    run("pnpm.cmd", "--filter", "@digipen/desktop", "exec", "tauri", *args)


def build(number, destination):
    config = NATIVE / "tauri.conf.json"
    data = json.loads(config.read_text())
    data["version"] = number
    data["plugins"]["updater"]["dangerousInsecureTransportProtocol"] = True
    config.write_text(json.dumps(data))
    tauri("build", "--bundles", "nsis")
    bundle = NATIVE / "target/release/bundle/nsis"
    [installer] = bundle.glob(f"DigiPen_{number}_*-setup.exe")
    shutil.copyfile(installer, destination)


def verify_install(directory, first, second):
    # The local server exposes only the public fixture, never the signing key.
    public = directory / "public"
    public.mkdir()
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(public))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        base = f"http://127.0.0.1:{server.server_port}"
        threading.Thread(target=server.serve_forever, daemon=True).start()
        key = directory / "fixture.key"
        tauri("signer", "generate", "--ci", "-p", "disposable", "-w", str(key))
        os.environ["DIGIPEN_UPDATE_PUBLIC_KEY"] = key.with_suffix(".key.pub").read_text().strip()
        os.environ["NO_PROXY"] = "127.0.0.1"
        target = public / "next.exe"
        build(second, target)
        os.environ["TAURI_SIGNING_PRIVATE_KEY"] = key.read_text().strip()
        os.environ["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"] = "disposable"
        try:
            tauri("signer", "sign", str(target))
        finally:
            del os.environ["TAURI_SIGNING_PRIVATE_KEY"]
            del os.environ["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"]
        entry = {"url": base + "/next.exe", "signature": (public / "next.exe.sig").read_text().strip()}
        feed = {"version": second, "platforms": {"windows-x86_64-nsis": entry}}
        (public / "latest.json").write_text(json.dumps(feed))

        # Only the disposable A build uses loopback and automated confirmation.
        # Keep the production comparison, download, signature check and install code.
        source = NATIVE / "src/updates.rs"
        code = source.read_text(encoding="utf8")
        replacements = {
            "https://github.com/gargieesingh/digipen/releases/latest/download/latest.json": base + "/latest.json",
            "if !trusted(&update.download_url)": f'if update.download_url.as_str() != "{base}/next.exe"',
            "if !confirm(app, &question)": 'if !question.starts_with("Install DigiPen ")',
            "Duration::from_secs(30)": "Duration::from_secs(5)",
        }
        for old, new in replacements.items():
            if code.count(old) != 1:
                raise ValueError("Update fixture needs review: " + old)
            code = code.replace(old, new)
        source.write_text(code, encoding="utf8")
        initial = directory / "start.exe"
        build(first, initial)
        print(f"Installing {first}, expecting signed in-app upgrade to {second}", flush=True)
        env = dict(os.environ, START_EXE=str(initial), FIRST=first, SECOND=second)
        run("pwsh", "-NoProfile", "-NonInteractive", "-File",
            ".github/releases/check-install.ps1", env=env, timeout=210)


if __name__ == "__main__":
    if os.name != "nt" or os.getenv("RUNNER_ENVIRONMENT") != "github-hosted":
        raise SystemExit("Use a disposable Windows Actions runner")
    current = version()
    prefix, patch = current.rsplit(".", 1)
    files = [NATIVE / name for name in ("src/updates.rs", "tauri.conf.json")]
    originals = {p: p.read_bytes() for p in files}
    try:
        with tempfile.TemporaryDirectory() as tmp:
            verify_install(Path(tmp), current, f"{prefix}.{int(patch) + 1}")
    finally:
        for path, content in originals.items():
            path.write_bytes(content)
