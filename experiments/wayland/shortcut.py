"""Optional, user-approved GlobalShortcuts session. Never grab a key directly."""
from uuid import uuid4

SERVICE = "org.freedesktop.portal.Desktop"
PATH = "/org/freedesktop/portal/desktop"
API = "org.freedesktop.portal.GlobalShortcuts"


def bind(toggle, release):
    try:
        import dbus
        from dbus.mainloop.glib import DBusGMainLoop
        bus = dbus.SessionBus(mainloop=DBusGMainLoop())
        portal = dbus.Interface(bus.get_object(SERVICE, PATH), API)
    except Exception as exc:
        print("Portal unavailable:", exc)
        return

    session = None

    def closed(*args):
        nonlocal session
        session = None
        release()

    def activated(handle, name, *_):
        if session and handle == session and name == "draw":
            toggle()

    def failed(error):
        closed()
        print("Shortcut unavailable. Use the toolbar.", error)

    def request(method, args, options, done):
        token = "digipen_" + uuid4().hex
        sender = bus.get_unique_name()[1:].replace(".", "_")
        path = PATH + "/request/" + sender + "/" + token

        def response(code, results):
            match.remove()
            if code:
                failed("Request cancelled or denied")
            else:
                done(results)

        match = bus.add_signal_receiver(
            response, "Response", "org.freedesktop.portal.Request", SERVICE, path
        )
        options["handle_token"] = token
        method(*args, dbus.Dictionary(options, signature="sv"),
               reply_handler=lambda _: None, error_handler=failed)

    def created(result):
        nonlocal session
        session = dbus.ObjectPath(result["session_handle"])
        bus.add_signal_receiver(closed, "Closed", "org.freedesktop.portal.Session",
                                SERVICE, session)
        shortcuts = dbus.Array([("draw", {
            "description": "Toggle DigiPen drawing",
            "preferred_trigger": "CTRL+SHIFT+d",
        })], signature="(sa{sv})")
        request(portal.BindShortcuts, (session, shortcuts, ""), {},
                lambda _: print("Check shortcut assignment in desktop settings."))

    bus.add_signal_receiver(activated, "Activated", API, SERVICE, PATH)
    bus.add_signal_receiver(
        lambda handle, shortcuts, *_: closed() if handle == session and not shortcuts else None,
        "ShortcutsChanged", API, SERVICE, PATH,
    )
    request(portal.CreateSession, (), {"session_handle_token": "s" + uuid4().hex}, created)
