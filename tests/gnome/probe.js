// Loaded only in a disposable CI session. Never installed in the extension package.
import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import Probe from "./probe.js";

function check(value, message) {
  if (!value) throw new Error(message);
}

export default class Test extends Probe {
  enable() {
    super.enable();
    this._test = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
      this._test = 0;
      const input = this._input;
      check(!input.visible && !input.reactive, "idle surface captures input");
      this._toggle();
      check(input.visible && input.reactive && this._key && this._timer, "activation failed");
      const event = {
        type: () => Clutter.EventType.BUTTON_PRESS,
        get_button: () => 1,
        get_device_tool: () => null,
        get_coords: () => [300, 300],
      };
      this._event(event);
      event.type = () => Clutter.EventType.MOTION;
      event.get_coords = () => [350, 325];
      this._event(event);
      check(this._points.length === 2, "stroke missing");
      this._stop();
      check(!input.visible && !input.reactive && this._canvas.visible, "release failed");
      check(!this._timer && !this._key, "stale hooks");
      this._toggle();
      this._test = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 17000, () => {
        this._test = 0;
        check(!input.visible && !input.reactive && !this._key, "timeout failed");
        this._toggle();
        this.disable();
        check(!this._input && !this._timer && !this._key && !this._canvas, "cleanup failed");
        console.log("DIGIPEN_GNOME_PROBE_OK");
        return GLib.SOURCE_REMOVE;
      });
      return GLib.SOURCE_REMOVE;
    });
  }

  disable() {
    if (this._test) GLib.Source.remove(this._test);
    this._test = 0;
    super.disable();
  }
}
