"""Model the D-Bus request lifecycle without touching a live desktop."""
from types import SimpleNamespace
import sys
import unittest
from unittest.mock import Mock, patch

import shortcut


class TestShortcut(unittest.TestCase):
    def setUp(self):
        self.signals = {}
        self.bus = Mock()
        self.portal = Mock()
        self.bus.get_unique_name.return_value = ":1.2"

        def subscribe(callback, signal, interface, sender, path):
            self.signals[signal] = callback
            return Mock()

        self.bus.add_signal_receiver.side_effect = subscribe
        dbus = SimpleNamespace(
            SessionBus=lambda **kw: self.bus, Interface=lambda *a: self.portal,
            Dictionary=lambda data, **kw: data, Array=lambda data, **kw: data,
            ObjectPath=str,
        )
        self.toggle, self.release = Mock(), Mock()
        with patch.dict(sys.modules, {
            "dbus": dbus, "dbus.mainloop": Mock(),
            "dbus.mainloop.glib": SimpleNamespace(DBusGMainLoop=Mock()),
        }):
            shortcut.bind(self.toggle, self.release)

    def test_cancel(self):
        self.signals["Response"](1, {})
        self.release.assert_called_once()
        self.portal.BindShortcuts.assert_not_called()

    def test_session_filter_and_revocation(self):
        self.signals["Response"](0, {"session_handle": "/session"})
        self.signals["Response"](0, {})
        self.signals["Activated"]("/other", "draw", 0, {})
        self.toggle.assert_not_called()
        self.signals["Activated"]("/session", "draw", 0, {})
        self.toggle.assert_called_once()
        self.signals["Closed"]({})
        self.release.assert_called_once()
        self.signals["Activated"]("/session", "draw", 0, {})
        self.toggle.assert_called_once()
