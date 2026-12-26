from wayland_probe import capabilities

missing = capabilities(None, None)
assert missing["layer_shell"] is None
assert missing["global_shortcuts"] is None
assert not capabilities("", "")["tablet"]
present = capabilities(
    "zwlr_layer_shell_v1 zwp_tablet_manager_v2",
    "org.freedesktop.portal.GlobalShortcuts",
)
assert present["layer_shell"] and present["tablet"] and present["global_shortcuts"]
assert not present["native_wayland_supported"]
