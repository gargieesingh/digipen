"""DigiPen manual Wayland backend. Run as a desktop user, never via sudo."""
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
    bar_width = 420
    # Do not allow a second full-screen input surface on this desktop.
    import fcntl
    lock = os.open(os.path.join(os.environ["XDG_RUNTIME_DIR"], "digipen-wayland.lock"),
                   os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit("DigiPen is already running.")

    display = Gdk.Display.get_default()
    monitors = [display.get_monitor(i) for i in range(display.get_n_monitors())]
    if not monitors:
        raise SystemExit("No active outputs.")
    layouts = [monitor.get_geometry() for monitor in monitors]
    windows, hosts, peers = [], [], []

    def repaint():
        for window in windows:
            window.queue_draw()

    def region():
        # Expand together only after EVERY renderer confirms this activation.
        active = ink.deadline is not None and all(check() for _, _, check in hosts)
        for window in windows:
            if not window.get_realized():
                continue
            width = window.get_allocated_width()
            height = window.get_allocated_height()
            if not active:
                width, height = min(width, bar_width), min(height, 48)
            window.get_window().input_shape_combine_region(
                cairo.Region(cairo.RectangleInt(0, 0, width, height)), 0, 0
            )
        repaint()

    def sync(active):
        for update, _, _ in hosts:
            update(active)
        region()

    def toggle():
        if all(ready() for _, ready, _ in hosts):
            ink.toggle()
            sync(ink.deadline is not None)

    def release():
        ink.release()
        sync(False)

    def tick():
        signal.alarm(10)
        if ink.expire():
            release()
        return True

    def setup(monitor, bounds):
        win = Gtk.Window()
        win.set_app_paintable(True)
        visual = win.get_screen().get_rgba_visual()
        if not visual:
            raise SystemExit("No transparent visual.")
        win.set_visual(visual)
        Layer.init_for_window(win)
        Layer.set_monitor(win, monitor)
        Layer.set_layer(win, Layer.Layer.OVERLAY)
        Layer.set_keyboard_mode(win, Layer.KeyboardMode.NONE)
        Layer.set_exclusive_zone(win, -1)
        for edge in (Layer.Edge.TOP, Layer.Edge.BOTTOM, Layer.Edge.LEFT, Layer.Edge.RIGHT):
            Layer.set_anchor(win, edge, True)

        def draw(widget, ctx):
            ctx.set_operator(cairo.OPERATOR_SOURCE)
            ctx.set_source_rgba(0, 0, 0, 0)
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            ctx.set_source_rgb(0.95, 0.23, 0.14)
            ctx.set_line_width(4)
            ctx.set_line_cap(cairo.LINE_CAP_ROUND)
            ctx.set_line_join(cairo.LINE_JOIN_ROUND)
            ctx.save()
            ctx.translate(-bounds.x, -bounds.y)
            for stroke in ink.strokes:
                ctx.set_source_rgb(*stroke.color)
                ctx.set_line_width(stroke.width)
                ctx.move_to(*stroke[0])
                for point in stroke:
                    ctx.line_to(*point)
                ctx.stroke()
            ctx.restore()
            ctx.set_source_rgb(0.07, 0.12, 0.2)
            ctx.rectangle(0, 0, bar_width, 48)
            ctx.fill()
            ctx.set_source_rgb(1, 1, 1)
            ctx.set_font_size(15)
            labels = ["Draw" if ink.deadline is None else "Stop", "",
                      f"{ink.widths[ink.width]} px", "Undo", "Clear", "Exit"]
            for index, label in enumerate(labels):
                ctx.move_to(index * 70 + 14, 30)
                ctx.show_text(label)
            ctx.set_source_rgb(*ink.colors[ink.color])
            ctx.arc(105, 24, 10, 0, 6.284)
            ctx.fill()
            return True

        def press(widget, event):
            if event.button != 1 or event.type != Gdk.EventType.BUTTON_PRESS:
                return
            if event.y < 48 and event.x < bar_width:
                ink.current = None
                button = int(event.x // 70)
                if button == 0:
                    toggle()
                elif button == 1:
                    ink.color = (ink.color + 1) % len(ink.colors)
                elif button == 2:
                    ink.width = (ink.width + 1) % len(ink.widths)
                elif button == 3:
                    ink.undo()
                elif button == 4:
                    ink.clear()
                elif button == 5:
                    win.destroy()
                    return
                repaint()
                return
            ink.point(bounds.x + event.x, bounds.y + event.y, True)
            repaint()

        def move(widget, event):
            if ink.current is not None:
                if any(0 <= bounds.x + event.x - b.x < bar_width and
                       0 <= bounds.y + event.y - b.y < 48 for b in layouts):
                    ink.current = None
                    return
                ink.point(bounds.x + event.x, bounds.y + event.y)
                repaint()

        if "shared_host" in sys.modules:
            import shared_host
            hosts.append(shared_host.attach(
                win, Gdk, GLib, shared_host.source, toggle, release, region,
                peers=peers, layouts=layouts))
        else:
            win.add_events(Gdk.EventMask.BUTTON_PRESS_MASK | Gdk.EventMask.BUTTON_RELEASE_MASK |
                           Gdk.EventMask.POINTER_MOTION_MASK)
            win.connect("draw", draw)
            win.connect("button-press-event", press)
            win.connect("motion-notify-event", move)
            win.connect("button-release-event", lambda *_: setattr(ink, "current", None))
        win.connect("realize", lambda *_: region())
        win.connect("size-allocate", lambda *_: region())
        win.connect("destroy", lambda *_: Gtk.main_quit())
        windows.append(win)


    for monitor, bounds in zip(monitors, layouts):
        setup(monitor, bounds)

    def reconfigure(*_):
        # Never retain full-screen input on stale outputs.
        release()
        Gtk.main_quit()

    display.connect("monitor-added", reconfigure)
    display.connect("monitor-removed", reconfigure)
    GLib.timeout_add(200, tick)
    # Close the whole process if the UI thread stops servicing events.
    import signal
    signal.signal(signal.SIGALRM, signal.SIG_DFL)
    signal.alarm(10)
    for window in windows:
        window.show_all()
    if "--shortcut" in sys.argv:
        from shortcut import bind
        bind(toggle, release)
    Gtk.main()


if __name__ == "__main__":
    main()
