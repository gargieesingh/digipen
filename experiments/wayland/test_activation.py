"""Exercise activation handshakes without a desktop or global input."""
import sys
import unittest
from unittest.mock import MagicMock, patch

from shared_host import attach


class ActivationTest(unittest.TestCase):
    def test_unresponsive_renderer_and_stale_ack(self):
        gi = MagicMock()
        repo = gi.repository
        repo.GtkLayerShell.get_protocol_version.return_value = 4
        manager = repo.WebKit2.UserContentManager.return_value
        glib = MagicMock()
        region = MagicMock()
        released = MagicMock()
        with patch.dict(sys.modules, {"gi": gi, "gi.repository": repo}):
            sync, ready, active = attach(
                MagicMock(), MagicMock(), glib, "", MagicMock(), released, region)
        receive = manager.connect.call_args.args[1]

        def send(value):
            message = MagicMock()
            message.get_js_value.return_value.to_string.return_value = value
            receive(manager, message)

        send("ready")
        self.assertTrue(ready())
        sync(True)
        self.assertFalse(active())
        _, timeout, request = glib.timeout_add.call_args.args
        timeout(request)
        released.assert_called_once()
        sync(False)
        sync(True)
        send(f"active:{request}")
        self.assertFalse(active())
        region.assert_not_called()
        current = glib.timeout_add.call_args.args[2]
        send(f"active:{current}")
        region.assert_called_once()
        self.assertTrue(active())
        timeout(current)
        released.assert_called_once()
        sync(False)
        self.assertFalse(active())


    def test_relay_only_while_confirmed_and_never_to_self(self):
        gi = MagicMock()
        repo = gi.repository
        repo.GtkLayerShell.get_protocol_version.return_value = 4
        manager = repo.WebKit2.UserContentManager.return_value
        other = MagicMock()
        peers = [other]
        with patch.dict(sys.modules, {"gi": gi, "gi.repository": repo}):
            sync, _, _ = attach(
                MagicMock(), MagicMock(), MagicMock(), "", MagicMock(),
                MagicMock(), MagicMock(), peers=peers)
        receive = manager.connect.call_args.args[1]

        def send(value):
            message = MagicMock()
            message.get_js_value.return_value.to_string.return_value = value
            receive(manager, message)

        send("ready")
        sync(True)
        send("peer:before")
        other.run_javascript.assert_not_called()
        send("active:1")
        send("peer:sample")
        other.run_javascript.assert_called_once_with(
            'window.receivePeer("sample")', None, None, None)
        sync(False)
        send("peer:late")
        self.assertEqual(other.run_javascript.call_count, 1)
