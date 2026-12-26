"""Capture only the synthetic 1280x800 CI display. No product dependency."""

import json
import os
import time
from pathlib import Path

from PIL import Image
from Xlib import X
from Xlib.ext import shape

POINTS = [(380, 300), (640, 400), (850, 500)]
COLOURS = [0x295DA8, 0xEEF4DA, 0xBE632C]
MAGENTA = 0xFF00FF


class DisplayProbe:
    def __init__(self, display, label):
        self.root = display.screen().root
        self.directory = Path(os.environ["DIGIPEN_X11_REPORT"]) / label
        self.directory.mkdir(parents=True, exist_ok=True)
        geom = self.root.get_geometry()
        self.size = (geom.width, geom.height)
        info = display.display.info
        fmt = next(f for f in info.pixmap_formats if f.depth == geom.depth)
        visual = next(v for depth in display.screen().allowed_depths
                      for v in depth.visuals if v.visual_id == display.screen().root_visual)
        masks = (visual.red_mask, visual.green_mask, visual.blue_mask)
        assert self.size == (1280, 800) and geom.depth == 24, geom
        assert fmt.bits_per_pixel == 32 and info.image_byte_order == X.LSBFirst, fmt
        assert masks == (0xFF0000, 0x00FF00, 0x0000FF), masks
        self.start = time.monotonic()
        self.expected = list(COLOURS)
        self.step = "starting"

    def capture(self, name, windows):
        raw = self.root.get_image(0, 0, *self.size, X.ZPixmap, 0xFFFFFFFF).data
        image = Image.frombytes("RGB", self.size, raw, "raw", "BGRX")
        image.save(self.directory / (name + ".png"))
        report = {
            "revision": os.getenv("GITHUB_SHA"), "seconds": time.monotonic() - self.start,
            "step": self.step, "expected_rgb": [f"{c:06x}" for c in self.expected],
            "points": POINTS, "actual_rgb": ["%02x%02x%02x" % image.getpixel(p) for p in POINTS],
            "raw_bgrx": [raw[i:i + 4].hex() for x, y in POINTS for i in [4 * (y * self.size[0] + x)]],
            "windows": [],
        }
        for w in windows:
            try:
                geom = w.get_geometry()
                attrs = w.get_attributes()
                report["windows"].append({
                    "id": w.id, "depth": geom.depth, "visual": attrs.visual,
                    "size": [geom.width, geom.height], "map_state": attrs.map_state,
                    "input": str(w.shape_get_rectangles(shape.SK.Input).rectangles),
                })
            except Exception as exc:
                report["windows"].append({"unavailable": str(exc)})
        print(name, json.dumps(report), flush=True)
        (self.directory / (name + ".json")).write_text(json.dumps(report, indent=2))

    def pixels(self):
        # Compare RGB, omitting only the Xvfb padding byte verified above.
        return [int.from_bytes(self.root.get_image(x, y, 1, 1, X.ZPixmap, 0xFFFFFFFF).data[:3],
                               "little") for x, y in POINTS]

    def verify(self, label, expected, timeout=5):
        self.step = label
        self.expected = list(expected)
        deadline = time.monotonic() + timeout
        since = None
        while time.monotonic() < deadline:
            actual = self.pixels()
            if actual == self.expected:
                if since is None:
                    since = time.monotonic()
                if time.monotonic() - since >= 0.4:
                    print(f"PASS: {label} {actual}", flush=True)
                    return
            else:
                since = None
            time.sleep(0.05)
        raise AssertionError(f"{label} at {POINTS}: expected RGB {expected}, got {actual}")

    def paint(self, probe, colours):
        origin = self.root.translate_coords(probe, 0, 0)
        for (x, y), colour in zip(POINTS, colours):
            gc = probe.create_gc(foreground=colour)
            probe.fill_rectangle(gc, x - origin.x - 50, y - origin.y - 50, 100, 100)
            gc.free()
        probe.get_geometry()  # Complete all preceding drawing requests.


def gtk_control():
    import gi
    gi.require_version("Gtk", "3.0")
    from gi.repository import Gtk
    import cairo

    window = Gtk.Window(type=Gtk.WindowType.POPUP)
    visual = window.get_screen().get_rgba_visual()
    if visual is None:
        raise RuntimeError("No RGBA visual available")
    window.set_visual(visual)
    window.set_app_paintable(True)
    window.set_default_size(1280, 800)
    window.move(0, 0)

    def draw(widget, context):
        context.set_operator(cairo.OPERATOR_SOURCE)
        context.set_source_rgba(0, 0, 0, 0)
        context.paint()
        # The opaque centre must change. A hidden control cannot pass.
        context.set_source_rgba(1, 0, 1, 1)
        context.rectangle(610, 370, 60, 60)
        context.fill()
        return True

    window.connect("draw", draw)
    window.show_all()
    Gtk.main()


if __name__ == "__main__":
    gtk_control()
