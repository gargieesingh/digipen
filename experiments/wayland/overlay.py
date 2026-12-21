"""Opt-in layer-shell prototype. Run as a desktop user, never via sudo."""
import os
import sys

from ink import Ink


def main():
    if os.geteuid() == 0 or os.getenv("XDG_SESSION_TYPE") != "wayland":
        raise SystemExit("Use a non-root Wayland session.")
    os.environ["GDK_BACKEND"] = "wayland"
    import cairo
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("GtkLayerShell", "0.1")
    from gi.repository import Gtk, Gdk, GLib, GtkLayerShell as Layer

    if not Layer.is_supported():
        raise SystemExit("No layer-shell support. No overlay opened.")
    ink = Ink()
    win = Gtk.Window()
    win.set_app_paintable(True)
    visual = win.get_screen().get_rgba_visual()
    if not visual:
        raise SystemExit("No transparent visual.")
    win.set_visual(visual)
    Layer.init_for_window(win)
    Layer.set_layer(win, Layer.Layer.OVERLAY)
    Layer.set_keyboard_mode(win, Layer.KeyboardMode.NONE)
    Layer.set_exclusive_zone(win, -1)
    for edge in (Layer.Edge.TOP, Layer.Edge.BOTTOM, Layer.Edge.LEFT, Layer.Edge.RIGHT):
        Layer.set_anchor(win, edge, True)

    def region():
        if not win.get_realized():
            return
        width = win.get_allocated_width()
        height = win.get_allocated_height()
        if ink.deadline is None:
            width, height = min(width, 270), min(height, 48)
        win.get_window().input_shape_combine_region(
            cairo.Region(cairo.RectangleInt(0, 0, width, height)), 0, 0
        )
        win.queue_draw()

    def toggle():
        ink.toggle()
        region()

    def release():
        ink.release()
        region()

    def draw(widget, ctx):
        ctx.set_operator(cairo.OPERATOR_SOURCE)
        ctx.set_source_rgba(0, 0, 0, 0)
        ctx.paint()
        ctx.set_operator(cairo.OPERATOR_OVER)
        ctx.set_source_rgb(0.95, 0.23, 0.14)
        ctx.set_line_width(4)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        for stroke in ink.strokes:
            ctx.move_to(*stroke[0])
            for point in stroke:
                ctx.line_to(*point)
            ctx.stroke()
        ctx.set_source_rgb(0.07, 0.12, 0.2)
        ctx.rectangle(0, 0, 270, 48)
        ctx.fill()
        ctx.set_source_rgb(1, 1, 1)
        ctx.set_font_size(15)
        for x, label in [(16, "Draw" if ink.deadline is None else "Stop"),
                         (111, "Clear"), (204, "Exit")]:
            ctx.move_to(x, 30)
            ctx.show_text(label)
        return True

    def press(widget, event):
        if event.button != 1 or event.type != Gdk.EventType.BUTTON_PRESS:
            return
        if event.y < 48 and event.x < 270:
            if event.x < 90:
                toggle()
            elif event.x < 180:
                ink.strokes.clear()
                ink.current = None
                win.queue_draw()
            else:
                win.destroy()
            return
        ink.point(event.x, event.y, True)
        win.queue_draw()

    def move(widget, event):
        if ink.current is not None:
            if event.x < 270 and event.y < 48:
                ink.current = None
                return
            ink.point(event.x, event.y)
            win.queue_draw()

    def tick():
        if ink.expire():
            region()
        return True

    win.add_events(Gdk.EventMask.BUTTON_PRESS_MASK | Gdk.EventMask.BUTTON_RELEASE_MASK |
                   Gdk.EventMask.POINTER_MOTION_MASK)
    win.connect("draw", draw)
    win.connect("button-press-event", press)
    win.connect("motion-notify-event", move)
    win.connect("button-release-event", lambda *_: setattr(ink, "current", None))
    win.connect("realize", lambda *_: region())
    win.connect("size-allocate", lambda *_: region())
    win.connect("destroy", lambda *_: Gtk.main_quit())
    GLib.timeout_add(200, tick)
    win.show_all()
    if "--shortcut" in sys.argv:
        from shortcut import bind
        bind(toggle, release)
    Gtk.main()


if __name__ == "__main__":
    main()
