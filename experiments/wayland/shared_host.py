"""Optional WebKit host. Only the native window controls input capture."""


import json


def attach(win, Gdk, GLib, source, toggle, release, region, peers=None, layouts=None):
    import gi
    gi.require_version("WebKit2", "4.1")
    from gi.repository import WebKit2, GtkLayerShell as Layer

    manager = WebKit2.UserContentManager()
    view = WebKit2.WebView.new_with_user_content_manager(manager)
    view.set_background_color(Gdk.RGBA(0, 0, 0, 0))
    view.set_can_focus(False)
    view.connect("context-menu", lambda *_: True)
    view.connect("web-process-terminated", lambda *_: win.destroy())
    settings = view.get_settings()
    settings.set_enable_html5_local_storage(False)
    settings.set_enable_page_cache(False)
    index = len(peers) if peers is not None else 0
    if peers is not None:
        peers.append(view)
    ready = False
    drawing = False
    generation = 0
    pending = None
    supports_text = (hasattr(Layer.KeyboardMode, "ON_DEMAND") and
                     getattr(Layer, "get_protocol_version", lambda: 0)() >= 4)

    def keyboard(enabled):
        enabled = enabled and supports_text and drawing
        mode = Layer.KeyboardMode.ON_DEMAND if enabled else Layer.KeyboardMode.NONE
        Layer.set_keyboard_mode(win, mode)
        view.set_can_focus(enabled)
        if enabled:
            view.grab_focus()

    def message(_, result):
        nonlocal ready, drawing, pending
        command = result.get_js_value().to_string()
        if command == "ready":
            ready = True
            if layouts and len(layouts) > 1:
                screens = [dict(position=dict(x=b.x, y=b.y), size=dict(width=b.width, height=b.height))
                           for b in layouts]
                view.run_javascript(
                    f"window.configureDisplays({index},{json.dumps(screens)})", None, None, None)
            if supports_text:
                view.run_javascript("window.enableText()", None, None, None)
        elif pending is not None and command == f"active:{pending}":
            pending = None
            drawing = True
            region()
        elif command.startswith("peer:") and drawing and peers and len(peers) > 1:
            # Fixed function name and JSON string data only, never evaluate the message.
            payload = json.dumps(command[5:])
            for other in peers:
                if other is not view:
                    other.run_javascript(f"window.receivePeer({payload})", None, None, None)
        elif command in ("text", "pointer"):
            keyboard(command == "text")
        elif command == "exit":
            win.destroy()
        elif command == "toggle" and ready:
            toggle()
        elif command == "stop":
            release()

    def expire_activation(request):
        if pending == request:
            release()
        return False

    def sync(active):
        nonlocal drawing, generation, pending
        generation += 1
        drawing = False
        pending = generation if active else None
        if not active:
            keyboard(False)
        if ready:
            # Keep the native input region toolbar-only until the renderer replies.
            if active:
                GLib.timeout_add(1200, expire_activation, generation)
            state = "true" if active else "false"
            view.run_javascript(f"window.setDrawing({state},{generation})", None, None, None)

    def check():
        if not ready:
            win.destroy()
        return False

    manager.connect("script-message-received::mode", message)
    if not manager.register_script_message_handler("mode"):
        raise SystemExit("Cannot attach the shared drawing surface.")
    manager.add_script(WebKit2.UserScript.new(
        source, WebKit2.UserContentInjectedFrames.TOP_FRAME,
        WebKit2.UserScriptInjectionTime.END, None, None))
    win.add(view)
    view.load_html("""<!doctype html><meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src 'unsafe-inline'"><body></body>""", None)
    GLib.timeout_add_seconds(8, check)
    return sync, lambda: ready, lambda: drawing
