#!/usr/bin/env python3
"""Exercise the real GTK/WebKit X11 windows in an isolated virtual desktop.

XTEST is used for the explicit shortcuts and clicks, not to claim real pen coverage.
Run only on an isolated Xvfb display started by CI.
"""

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from Xlib import X, display, error
from Xlib.ext import shape

from x11_evidence import COLOURS, MAGENTA, DisplayProbe


def wait_for(description, condition, timeout=20):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            value = condition()
            if value:
                return value
        except error.XError:
            pass
        time.sleep(0.1)
    raise AssertionError(f"Timed out waiting for {description}")


def main():
    if not __debug__ or os.environ.get("DIGIPEN_XVFB") != "1":
        raise RuntimeError("Use tests/linux/run_x11.sh with assertions enabled")
    control = sys.argv[1] == "--control"
    binary = None if control else Path(sys.argv[1]).resolve()
    if not control:
        assert binary.is_file(), binary
    mode = sys.argv[2] if control else "-n"
    assert mode in ("-a", "-n")
    label = "gtk" + mode if control else "digipen"
    print(f"Testing {label}, compositor: xcompmgr {mode}")
    with tempfile.TemporaryDirectory(prefix="digipen-x11-") as tmp:
        env = dict(os.environ)
        env.update(
            GDK_BACKEND="x11",
            XDG_SESSION_TYPE="x11",
            XDG_CONFIG_HOME=tmp,
            XDG_DATA_HOME=tmp,
            XDG_CACHE_HOME=tmp,
            WEBKIT_DISABLE_DMABUF_RENDERER="1",
        )
        env.pop("WAYLAND_DISPLAY", None)
        env.pop("WAYLAND_SOCKET", None)
        d = display.Display()
        root = d.screen().root
        wm_atom = d.intern_atom("_NET_SUPPORTING_WM_CHECK")
        compositor_atom = d.intern_atom("_NET_WM_CM_S0")
        stack_atom = d.intern_atom("_NET_CLIENT_LIST_STACKING")

        def windows():
            prop = root.get_full_property(stack_atom, X.AnyPropertyType)
            return [
                d.create_resource_object("window", item)
                for item in ([] if prop is None else prop.value)
            ]

        def visible(name):
            for window in windows():
                try:
                    if window.get_wm_name() == name and window.get_attributes().map_state == X.IsViewable:
                        return window
                except error.XError:
                    continue
            return None

        def input_rectangles(window):
            return window.shape_get_rectangles(shape.SK.Input).rectangles

        def input_targets(window):
            targets = [window]
            parent = window.query_tree().parent
            while parent.id != root.id:
                targets.append(parent)
                parent = parent.query_tree().parent
            return targets

        def passthrough(window):
            return all(not input_rectangles(target) for target in input_targets(window))

        def click_details(overlay, probe):
            return (
                f"pointer child={root.query_pointer().child}, "
                f"overlay/client frames={[(w.id, input_rectangles(w)) for w in input_targets(overlay)]}, "
                f"probe={probe.id}, probe position={root.translate_coords(probe, 0, 0)}"
            )

        def key(combo):
            subprocess.run(["xdotool", "key", "--clearmodifiers", combo], check=True, env=env)

        def click(x, y):
            subprocess.run(
                ["xdotool", "mousemove", str(x), str(y), "click", "1"],
                check=True,
                env=env,
            )

        def probe_clicked(timeout=2):
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                while d.pending_events():
                    if d.next_event().type == X.ButtonPress:
                        return True
                time.sleep(0.02)
            return False

        processes = []
        report = DisplayProbe(d, label)
        app_log = report.directory / "app.log"
        try:
            wm = subprocess.Popen(["openbox"], env=env)
            processes.append(wm)
            wait_for("window manager", lambda: root.get_full_property(wm_atom, X.AnyPropertyType))
            if not control:
                diagnostics = subprocess.run(
                    [str(binary), "--diagnostics"],
                    env=env,
                    capture_output=True,
                    text=True,
                    check=True,
                    timeout=10,
                )
                diagnostic_data = json.loads(diagnostics.stdout)
                assert diagnostic_data["session"] == "x11", diagnostic_data
                assert diagnostic_data["compositor_available"] is False, diagnostic_data
                assert diagnostic_data["hardware_test_required"] is True, diagnostic_data
                print("PASS: diagnostic-only launch without overlay")
                unsupported = subprocess.run(
                    [str(binary)],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=10,
                )
                assert unsupported.returncode != 0, "App must reject a non-compositing X11 session"
                assert "compositing is unavailable" in unsupported.stderr, unsupported.stderr
                print("PASS: non-compositing session refused")

            compositor = subprocess.Popen(["xcompmgr", mode], env=env)
            processes.append(compositor)
            wait_for("compositor", lambda: d.get_selection_owner(compositor_atom))
            probe = root.create_window(
                40, 100, 1100, 600, 0, d.screen().root_depth,
                X.InputOutput, X.CopyFromParent,
                background_pixel=d.screen().white_pixel,
                event_mask=X.ButtonPressMask,
            )
            probe.set_wm_name("DigiPen smoke probe")
            probe.map()
            d.sync()
            wait_for("probe window", lambda: visible("DigiPen smoke probe"))
            time.sleep(0.3)  # Let the compositor paint the underlying test window.
            click(640, 400)
            assert probe_clicked(), "Baseline probe did not receive the click before DigiPen launched"
            report.paint(probe, COLOURS)
            report.verify("test pattern before overlay", COLOURS)
            report.capture("before", [probe])
            if control:
                with app_log.open("w") as out:
                    gtk = subprocess.Popen(
                        [sys.executable, str(Path(__file__).with_name("x11_evidence.py"))],
                        env=env, stdout=out, stderr=out,
                    )
                    processes.append(gtk)
                    report.verify("GTK transparent edges and opaque marker", [COLOURS[0], MAGENTA, COLOURS[2]])
                    assert gtk.poll() is None, "GTK control quit unexpectedly"
                    assert report.pixels() != COLOURS, "Opaque marker was not detected"
                    report.capture("gtk-control", windows())
                return

            with app_log.open("w") as out:
                app = subprocess.Popen([str(binary)], env=env, stdout=out, stderr=out)
                processes.append(app)
                def running_overlay():
                    if app.poll() is not None:
                        raise AssertionError(f"DigiPen exited unexpectedly: {app.returncode}")
                    return visible("DigiPen Overlay 0")

                overlay = wait_for("DigiPen overlay", running_overlay, 45)
                wait_for("pass-through input shape", lambda: passthrough(overlay))
                assert not visible("DigiPen Toolbar"), "Toolbar must start hidden"
                click(640, 400)
                assert probe_clicked(), click_details(overlay, probe)
                report.capture("after-launch", input_targets(overlay))
                report.verify("DigiPen transparent overlay", COLOURS, timeout=20)
                changed = [COLOURS[0], 0x32775A, COLOURS[2]]
                report.paint(probe, changed)
                report.verify("live desktop update through DigiPen", changed)
                report.capture("verified", input_targets(overlay))
                print("PASS: initial overlay is transparent and click-through")

                for cycle in range(3):
                    key("ctrl+shift+d")
                    toolbar = wait_for("toolbar", lambda: visible("DigiPen Toolbar"))
                    wait_for("drawing input shape", lambda: input_rectangles(overlay))
                    wait_for(
                        "toolbar above overlay",
                        lambda: [w.id for w in windows()].index(toolbar.id)
                        > [w.id for w in windows()].index(overlay.id),
                    )
                    if cycle == 0:
                        report.capture("drawing", [overlay, toolbar])
                    click(640, 400)
                    assert not probe_clicked(0.5), "Draw mode allowed a click through"
                    key("Escape")
                    wait_for("toolbar hidden", lambda: not visible("DigiPen Toolbar"))
                    wait_for("click-through restored", lambda: passthrough(overlay))
                    click(640, 400)
                    assert probe_clicked(), f"Underlying click blocked after cycle {cycle}"
                print("PASS: repeated draw/escape transitions, toolbar above overlay")

                key("ctrl+shift+d")
                toolbar = wait_for("toolbar before close", lambda: visible("DigiPen Toolbar"))

                def toolbar_bar_region():
                    rects = input_rectangles(toolbar)
                    if len(rects) == 1 and rects[0].width < toolbar.get_geometry().width - 4:
                        return rects[0]
                    return None

                def sized_bar(kind):
                    bar = toolbar_bar_region()
                    if bar is None:
                        return None
                    if kind == "top" and bar.width > 500 and 38 <= bar.height < 70:
                        return bar
                    if kind == "right" and bar.height > 500 and 38 <= bar.width < 70:
                        return bar
                    if kind == "mini" and 40 <= bar.width <= 60 and 40 <= bar.height <= 60:
                        return bar
                    return None

                def click_control(kind, offset):
                    bar = wait_for(kind + " toolbar", lambda: sized_bar(kind))
                    pos = root.translate_coords(toolbar, 0, 0)
                    if kind == "right":
                        assert pos.x + bar.x > 1150, "Toolbar not on the right edge"
                        click(pos.x + bar.x + bar.width // 2, pos.y + bar.y + bar.height - offset)
                    else:
                        click(pos.x + bar.x + bar.width - offset, pos.y + bar.y + bar.height // 2)

                def check_shape_hover(kind):
                    bar = wait_for(kind + " toolbar", lambda: sized_bar(kind))
                    pos = root.translate_coords(toolbar, 0, 0)
                    # Seven controls and two dividers follow Shapes.
                    offset = 26 + 7 * 34 + 2 * 11
                    x = bar.width - offset if kind == "top" else bar.width // 2
                    y = bar.height - offset if kind == "right" else bar.height // 2
                    subprocess.run(
                        ["xdotool", "mousemove", str(pos.x + bar.x + x), str(pos.y + bar.y + y)],
                        check=True,
                        env=env,
                    )
                    wait_for("hover opens shapes", lambda: len(input_rectangles(toolbar)) > 1)
                    current = root.translate_coords(toolbar, 0, 0)
                    assert (current.x, current.y) == (pos.x, pos.y), "Popup moved the toolbar"
                    subprocess.run(["xdotool", "mousemove", "640", "400"], check=True, env=env)
                    wait_for("hover closes shapes", lambda: sized_bar(kind))

                def fold_and_restore(kind):
                    before = wait_for(kind + " before folding", lambda: sized_bar(kind))
                    click_control(kind, 60)
                    mini = wait_for("folded toolbar", lambda: sized_bar("mini"))
                    assert (mini.x, mini.y) == (before.x, before.y), "Restore button moved"
                    click_control("mini", 26)
                    after = wait_for(kind + " restored", lambda: sized_bar(kind))
                    assert (after.x, after.y) == (before.x, before.y), "Toolbar moved on restore"

                check_shape_hover("top")
                # The final three controls are Dock, Minimize and Close, spaced 34px apart.
                click_control("top", 94)
                check_shape_hover("right")
                fold_and_restore("right")
                click_control("right", 94)
                fold_and_restore("top")

                # A grip drag leaves the original hit region before release.
                start = wait_for("horizontal grip", lambda: sized_bar("top"))
                pos = root.translate_coords(toolbar, 0, 0)
                x, y = pos.x + start.x + 23, pos.y + start.y + 26
                subprocess.run(
                    ["xdotool", "mousemove", str(x), str(y), "mousedown", "1",
                     "sleep", "0.1", "mousemove", str(x + 120), str(y + 150),
                     "sleep", "0.1", "mouseup", "1"],
                    check=True, env=env,
                )

                def moved():
                    current = sized_bar("top")
                    return current and current.x > start.x + 100 and current.y > start.y + 130

                wait_for("toolbar at drag destination", moved)
                fold_and_restore("top")
                print("PASS: grip drag and leading-edge minimize on both axes")
                bar = wait_for("restored horizontal bar", lambda: sized_bar("top"))
                print("PASS: right dock, minimize and restore on both edges")
                position = root.translate_coords(toolbar, 0, 0)
                # Close is the last 32px button; the hit-area includes 4px padding.
                click(position.x + bar.x + bar.width - 26, position.y + bar.y + bar.height // 2)
                wait_for("toolbar closed", lambda: not visible("DigiPen Toolbar"))
                wait_for("overlay destroyed by toolbar", lambda: not visible("DigiPen Overlay 0"))
                click(640, 400)
                assert probe_clicked(), "Desktop blocked after closing via toolbar"
                print("PASS: toolbar close button is accessible and releases the desktop")

                key("ctrl+shift+d")
                wait_for("draw before emergency exit", lambda: visible("DigiPen Toolbar"))
                key("ctrl+alt+shift+d")
                assert app.wait(timeout=10) == 0, "Emergency shortcut did not exit cleanly"
                click(640, 400)
                assert probe_clicked(), "Desktop remained blocked after emergency exit"
                print("PASS: emergency exit restores desktop")

                app = subprocess.Popen([str(binary)], env=env, stdout=out, stderr=out)
                processes.append(app)
                wait_for("overlay after relaunch", lambda: visible("DigiPen Overlay 0"), 45)
                key("ctrl+shift+d")
                wait_for("draw before compositor loss", lambda: visible("DigiPen Toolbar"))
                compositor.terminate()
                compositor.wait(timeout=5)
                assert app.wait(timeout=10) != 0, "App must fail safely on compositor loss"
                click(640, 400)
                assert probe_clicked(), "Desktop remained blocked after compositor loss"
                print("PASS: compositor loss releases desktop")
        except Exception:
            try:
                report.capture("failure", windows())
            except Exception as exc:
                print("Could not save failure screenshot:", exc)
            raise
        finally:
            if app_log.exists():
                print("DigiPen output:\n" + app_log.read_text(errors="replace"))
            for process in reversed(processes):
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
            d.close()


if __name__ == "__main__":
    main()
