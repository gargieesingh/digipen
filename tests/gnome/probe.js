// Loaded only in a disposable CI session. Never installed in the extension package.
import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import Probe, { pressureOf } from "./probe.js";

function check(value, message) {
  if (!value) throw new Error(message);
}

export default class Test extends Probe {
  _exerciseTools() {
    const editor = this._editor;
    const click = (name) => this._toolbar.buttons.get(name).emit("clicked", 1);
    const send = (type, x, y, pen = false) => {
      const axes = [];
      axes[Clutter.InputAxis.PRESSURE] = 0.81;
      this._event({
        type: () => type,
        get_button: () => 1,
        get_device_tool: () => (pen ? {} : null),
        get_coords: () => [x, y],
        get_axes: () => axes,
      });
      check(this._input.reactive, "unexpected release during input");
    };
    const { BUTTON_PRESS, MOTION, BUTTON_RELEASE } = Clutter.EventType;
    const drag = (a, b, c, d) => {
      send(BUTTON_PRESS, a, b);
      send(MOTION, c, d);
      send(BUTTON_RELEASE, c, d);
    };
    const last = () => [...editor.scene].at(-1);
    check(this._canvases.length === 2, "two outputs required");
    const second = Main.layoutManager.monitors.find((m) => m !== Main.layoutManager.primaryMonitor);
    click("DigiPen · Draw");
    this._placeToolbar([second.x + 40, second.y + 120]);
    check(this._display === second, "toolbar did not open on pointer output");
    click("Size 5");
    check(editor.toolState.widths.pen === 12, "width preset");
    click("Color 2");
    check(editor.toolState.color === "#FFFFFF", "palette");
    send(BUTTON_PRESS, second.x + 40, second.y + 120, true);
    const point = editor.liveStroke.points[0];
    check(
      point.x === second.x + 40 && point.y === second.y + 120 && point.p === 0.81,
      "pen coordinates or pressure",
    );
    check(pressureOf({ get_axes: () => [] }, {}) === 0.5, "pressure fallback");
    check(
      pressureOf(
        {
          get_axes: () => {
            throw Error("no axes");
          },
        },
        {},
      ) === 0.5,
      "unavailable pressure",
    );
    const axes = [];
    axes[Clutter.InputAxis.PRESSURE] = 0.27;
    check(pressureOf({ get_axes: () => [axes, axes.length] }, {}) === 0.27, "tuple axes");
    send(BUTTON_RELEASE, second.x + 40, second.y + 120, true);
    click("Pressure");
    send(BUTTON_PRESS, 75, 480, true);
    check(editor.liveStroke.points[0].p === 0.5, "disabled pressure");
    send(BUTTON_RELEASE, 75, 480, true);
    click("Pressure");
    click("Highlighter");
    drag(50, 540, 110, 540);
    check(last().tool === "highlighter", "highlighter");
    const highlight = last();
    click("Eraser");
    send(MOTION, 80, 540);
    check(this._cursor?.x === 80, "eraser hover");
    drag(80, 530, 80, 550);
    check(!editor.scene.has(highlight.id), "erase");
    click("Undo");
    check(editor.scene.has(highlight.id), "restore highlight");
    click("Redo");
    check(!editor.scene.has(highlight.id), "redo erase");
    click("Shape");
    click("Square");
    click("Fill");
    drag(100, 200, 200, 300);
    const square = last();
    check(square.filled, "solid fill");
    click("Cloud");
    click("Sketch");
    drag(400, 200, 510, 300);
    const cloud = last();
    check(cloud.sketch, "sketch fill");
    click("Arrow");
    drag(190, 250, 455, 250);
    const arrow = last();
    check(arrow.startBinding === square.id && arrow.endBinding === cloud.id, "bindings");
    click("Select");
    drag(130, 220, 130, 310);
    check(last().from.y !== arrow.from.y, "arrow did not follow");
    const box = editor.selectionBBox;
    drag(box.maxX, box.maxY, box.maxX + 25, box.maxY + 25);
    check(editor.selectionBBox.maxX > box.maxX, "resize");
    click("Delete");
    check(!editor.scene.has(square.id), "delete");
    click("Undo");
    check(editor.scene.has(square.id), "undo selection");
    click("Text");
    send(BUTTON_PRESS, 210, 460);
    const field = this._entry.clutter_text;
    check(global.stage.get_key_focus() === field, "text focus");
    field.set_text("GNOME");
    this._onKey(Clutter.KEY_Return, Clutter.ModifierType.SHIFT_MASK);
    check(editor.editingText.text.includes("\n"), "multiline draft");
    field.set_text("GNOME");
    this._onKey(Clutter.KEY_Return, 0);
    check(!this._entry && last().text === "GNOME", "text commit");
    send(BUTTON_PRESS, 215, 465);
    check(editor.editingText.id === last().id, "reopen label");
    this._entry.clutter_text.set_text("discard");
    this._onKey(Clutter.KEY_Escape, 0);
    check(!this._entry && last().text === "GNOME" && this._input.reactive, "cancel edit");
    send(BUTTON_PRESS, 215, 465);
    this._entry.clutter_text.set_text("updated");
    this._onKey(Clutter.KEY_Return, 0);
    check(last().text === "updated", "edit label");
    click("Undo");
    check(last().text === "GNOME", "undo text edit");
    click("Laser");
    send(MOTION, 300, 500);
    check(this._cursor?.y === 500, "laser hover");
    const before = editor.scene.size;
    drag(300, 500, 400, 550);
    check(
      editor.scene.size === before && this._fade && editor.laser.visible.length,
      "laser history",
    );
    click("Select");
    drag(130, 310, 135, 315);
    check(editor.selectionBBox, "selection handles");
    this._test = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 3600, () => {
      this._test = 0;
      check(this._mixed && this._input.reactive, "mixed Cairo frame failed");
      check(!this._fade && !editor.laser.visible.length, "laser did not expire");
      click("Text");
      send(BUTTON_PRESS, 550, 400);
      this._entry.clutter_text.set_text("interrupted");
      this._position();
      check(
        !this._entry && !this._key && !this._input.reactive && last().text === "interrupted",
        "display change lost focus or text",
      );
      click("Clear");
      click("Pen");
      check(!editor.scene.size, "clear");
      this._exerciseSafety();
      return GLib.SOURCE_REMOVE;
    });
  }

  enable() {
    this._painted = false;
    super.enable();
    const renderer = this._renderer;
    const paint = renderer.paint.bind(renderer);
    renderer.paint = (ctx, editor, time, cursor, screen) => {
      paint(ctx, editor, time, cursor, screen);
      if (editor.scene.size) this._painted = true;
      if (editor.selectionBBox && editor.laser.visible.length) this._mixed = true;
    };
    this._test = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
      this._test = 0;
      this._exerciseTools();
      return GLib.SOURCE_REMOVE;
    });
  }

  _exerciseSafety() {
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
    check(!input.visible && !input.reactive && this._surface.visible, "release failed");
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
      check(
        !this._input &&
          !this._timer &&
          !this._key &&
          !this._surface &&
          !this._entry &&
          !this._fade &&
          !this._canvases.length,
        "cleanup failed",
      );
      console.log("DIGIPEN_GNOME_PROBE_OK");
      return GLib.SOURCE_REMOVE;
    });
  }

  disable() {
    if (this._test) GLib.Source.remove(this._test);
    this._test = 0;
    super.disable();
  }
}
