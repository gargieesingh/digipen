// Loaded only in a disposable CI session. Never installed in the extension package.
import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import Probe from "./probe.js";

function check(value, message) {
  if (!value) throw new Error(message);
}

export default class Test extends Probe {
  enable() {
    this._painted = false;
    super.enable();
    const renderer = this._renderer;
    const paint = renderer.paint.bind(renderer);
    renderer.paint = (ctx, editor, time) => {
      paint(ctx, editor, time);
      if (editor.scene.size) this._painted = true;
    };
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
      const editor = this._editor;
      check(editor.liveStroke?.points.length === 2, "live stroke missing");
      event.type = () => Clutter.EventType.BUTTON_RELEASE;
      this._event(event);
      check(editor.scene.size === 1, "stroke missing");
      this._history.undo(editor);
      check(editor.scene.size === 0, "undo failed");
      this._history.redo(editor);
      check(editor.scene.size === 1, "redo failed");
      event.type = () => Clutter.EventType.BUTTON_PRESS;
      this._event(event);
      event.type = () => Clutter.EventType.MOTION;
      event.get_coords = () => [390, 360];
      this._event(event);
      this._stop();
      this._stop();
      check(!input.visible && !input.reactive && this._canvas.visible, "release failed");
      check(!editor.liveStroke && editor.scene.size === 2, "stop lost or duplicated ink");
      check(!this._timer && !this._key, "stale hooks");
      this._toggle();
      event.type = () => Clutter.EventType.BUTTON_PRESS;
      this._event(event);
      this._test = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 17000, () => {
        this._test = 0;
        check(!input.visible && !input.reactive && !this._key, "timeout failed");
        check(!editor.liveStroke && editor.scene.size === 3, "timeout lost the stroke");
        this._history.undo(editor);
        check(editor.scene.size === 2, "interrupted stroke must be undoable");
        check(this._painted, "no shared outline reached Cairo");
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
