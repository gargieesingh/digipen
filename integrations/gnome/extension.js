import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import St from "gi://St";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";

import { Editor, LocalHistory, nextInkColor, nextInkWidth } from "./ink.js";

import { InkRenderer, measureLine } from "./renderer.js";

const now = () => GLib.get_monotonic_time() / 1000;

export default class DigiPenProbe extends Extension {
  enable() {
    this._history = new LocalHistory();
    this._editor = new Editor(
      {
        onCommit: ({ id }) => this._history.record(id),
        onTextEdit: (request) => this._edit(request),
      },
      { now, measureLine },
    );
    this._renderer = new InkRenderer();
    this._timer = 0;
    this._drawing = false;
    try {
      this._canvas = new St.DrawingArea({ reactive: false });
      this._canvas.connect("repaint", () => this._paint());
      this._input = new St.Widget({ reactive: false, visible: false });
      this._input.connect("event", (_, event) => this._event(event));
      this._button = new St.Button({
        label: "DigiPen · Draw",
        style: "background-color: #172137; color: white; border-radius: 12px; padding: 10px;",
      });
      this._button.connect("clicked", () => this._toggle());
      this._bar = new St.BoxLayout();
      this._bar.add_child(this._button);
      const action = (label, run) => {
        const button = new St.Button({ label, style: this._button.style });
        button.connect("clicked", () => {
          this._finish();
          this._commitLabel();
          run(button);
          this._canvas.queue_repaint();
        });
        this._bar.add_child(button);
      };
      const editor = this._editor;
      action("pen", (button) => {
        const tools = ["pen", "highlighter", "eraser"];
        const tool = tools[(tools.indexOf(editor.toolState.tool) + 1) % tools.length];
        editor.setToolState({ ...editor.toolState, tool });
        button.label = tool;
      });
      action("Shape", () => {
        const kinds = ["cloud", "square", "circle", "triangle", "diamond", "line", "arrow"];
        const state = editor.toolState;
        const index = state.tool === "shape" ? (kinds.indexOf(state.shape) + 1) % kinds.length : 0;
        editor.setToolState({ ...state, tool: "shape", shape: kinds[index] });
      });
      action("Style", () => {
        const state = editor.toolState;
        editor.setToolState({
          ...state,
          filled: !state.filled && !state.sketch,
          sketch: state.filled,
        });
      });
      action("Color", () => {
        const state = editor.toolState;
        editor.setToolState({ ...state, color: nextInkColor(state.color) });
      });
      action("Size", () => editor.setToolState(nextInkWidth(editor.toolState)));
      action("Text", () => editor.setToolState({ ...editor.toolState, tool: "text" }));
      action("Laser", () => editor.setToolState({ ...editor.toolState, tool: "laser" }));
      action("Select", () => editor.setToolState({ ...editor.toolState, tool: "select" }));
      action("Delete", () => editor.deleteSelection());
      action("Undo", () => this._history.undo(editor));
      action("Redo", () => this._history.redo(editor));
      action("Clear", () => {
        editor.clearAll();
        this._clearLaser();
      });
      Main.layoutManager.addTopChrome(this._canvas);
      Main.layoutManager.addTopChrome(this._input);
      Main.layoutManager.addTopChrome(this._bar);
      this._position();
      this._monitors = Main.layoutManager.connect("monitors-changed", () => this._position());
      this._overview = Main.overview.connect("showing", () => this._stop());
    } catch (error) {
      this.disable();
      throw error;
    }
  }

  disable() {
    this._stop();
    if (this._monitors) Main.layoutManager.disconnect(this._monitors);
    if (this._overview) Main.overview.disconnect(this._overview);
    this._monitors = this._overview = 0;
    this._bar?.destroy();
    this._bar = null;
    this._input?.destroy();
    this._input = null;
    this._canvas?.destroy();
    this._canvas = this._button = null;
    this._editor = this._history = this._renderer = null;
  }

  _position() {
    this._stop();
    const monitor = Main.layoutManager.primaryMonitor;
    if (!monitor) {
      this._bar.hide();
      this._canvas.hide();
      return;
    }
    const { x, y, width, height } = monitor;
    this._canvas.set_position(x, y);
    this._canvas.set_size(width, height);
    this._input.set_position(x, y);
    this._input.set_size(width, height);
    this._canvas.show();
    this._canvas.queue_repaint();
    this._bar.set_position(x + 16, y + Main.panel.height + 12);
    this._bar.show();
  }

  _toggle() {
    if (this._input.reactive) {
      this._stop();
      return;
    }
    try {
      this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 15000, () => {
        this._timer = 0;
        this._stop();
        return GLib.SOURCE_REMOVE;
      });
      this._key = global.stage.connect("captured-event", (_, event) => {
        if (event.type() !== Clutter.EventType.KEY_PRESS) return Clutter.EVENT_PROPAGATE;
        return this._onKey(event.get_key_symbol(), event.get_state());
      });
      this._button.label = "Stop · Esc";
      this._input.show();
      this._input.reactive = true;
    } catch (error) {
      this._stop();
      console.error(error);
    }
  }

  _onKey(key, state) {
    if (this._entry) {
      if (key === Clutter.KEY_Escape) this._commitLabel(true);
      else if (key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) {
        if (state & Clutter.ModifierType.SHIFT_MASK) {
          this._entry.clutter_text.insert_text("\n", -1);
        } else this._commitLabel();
      } else return Clutter.EVENT_PROPAGATE;
    } else if (key === Clutter.KEY_Escape) {
      this._stop();
    } else {
      return Clutter.EVENT_PROPAGATE;
    }
    return Clutter.EVENT_STOP;
  }

  _commitLabel(cancel = false) {
    const draft = this._editor?.editingText;
    if (!draft) return;
    const original = this._editor.scene.get(draft.id);
    this._editor.commitText(cancel ? (original?.text ?? "") : draft.text);
    this._canvas.queue_repaint();
  }

  _edit(request) {
    if (this._blur) GLib.Source.remove(this._blur);
    this._blur = 0;
    const previous = this._entry;
    this._entry = null;
    if (previous) {
      const focus = global.stage.get_key_focus();
      if (focus && previous.contains(focus)) global.stage.set_key_focus(null);
      previous.destroy();
    }
    if (!request) return;
    const { at, fontSize, color, text } = request;
    const monitor = Main.layoutManager.primaryMonitor;
    const entry = new St.Entry({
      can_focus: true,
      style: `font: ${fontSize}px Sans; color: ${color}; padding: 4px; border: 1px solid #6495ed;`,
    });
    this._entry = entry;
    const field = entry.clutter_text;
    field.set_single_line_mode(false);
    field.set_max_length(512);
    field.set_text(text);
    const update = () => {
      const value = field.get_text();
      const lines = value.split("\n");
      const widest = Math.max(100, ...lines.map((line) => measureLine(line, fontSize)));
      const width = Math.min(monitor.width, widest + 20);
      const height = Math.min(monitor.height / 2, lines.length * fontSize * 1.25 + 16);
      const x = Math.max(monitor.x, Math.min(at.x - 5, monitor.x + monitor.width - width));
      const y = Math.max(monitor.y, Math.min(at.y - 5, monitor.y + monitor.height - height));
      entry.set_position(x, y);
      entry.set_size(width, height);
      this._editor.setEditingText(value, { x: x + 5, y: y + 5 });
    };
    field.connect("text-changed", update);
    field.connect("key-focus-out", () => {
      if (this._entry !== entry || this._blur) return;
      this._blur = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
        this._blur = 0;
        if (!field.has_key_focus()) this._commitLabel();
        return GLib.SOURCE_REMOVE;
      });
    });
    update();
    Main.layoutManager.addTopChrome(entry);
    field.grab_key_focus();
  }

  _clearLaser() {
    if (this._fade) GLib.Source.remove(this._fade);
    this._fade = 0;
    this._laserSamples = 0;
    this._editor?.laser.clear();
  }

  _finish() {
    if (!this._drawing) return;
    this._drawing = false;
    this._editor.pointerUp(now());
    const trail = this._editor.laser;
    if (!trail.visible.length || this._fade) return;
    this._fade = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 33, () => {
      const time = now();
      const alive = trail.prune(time);
      if (trail.opacity(time) < 1) this._canvas.queue_repaint();
      if (alive) return GLib.SOURCE_CONTINUE;
      this._fade = this._laserSamples = 0;
      return GLib.SOURCE_REMOVE;
    });
  }

  _stop() {
    if (this._input) {
      this._input.reactive = false;
      this._input.hide();
    }

    if (this._key) global.stage.disconnect(this._key);
    if (this._timer) GLib.Source.remove(this._timer);
    this._key = this._timer = 0;
    if (this._button) this._button.label = "DigiPen · Draw";
    this._finish();
    this._commitLabel();
    this._clearLaser();
    this._canvas?.queue_repaint();
  }

  _event(event) {
    if (!this._input.reactive) return Clutter.EVENT_PROPAGATE;
    try {
      const type = event.type();
      const editor = this._editor;
      if (type === Clutter.EventType.BUTTON_RELEASE && event.get_button() === 1) {
        this._finish();
      } else {
        const down = type === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1;
        if (!down && (type !== Clutter.EventType.MOTION || !this._drawing)) {
          return Clutter.EVENT_PROPAGATE;
        }
        const [ok, x, y] = this._canvas.transform_stage_point(...event.get_coords());
        if (!ok) return Clutter.EVENT_STOP;
        const point = { x, y, pressure: 0.5, time: now() };
        const shift = Boolean(event.get_state?.() & Clutter.ModifierType.SHIFT_MASK);
        if (editor.toolState.tool === "laser" && ++this._laserSamples > 2048) {
          this._stop();
          return Clutter.EVENT_STOP;
        }
        if (down) {
          // Bound work on the Shell thread without silently dropping older strokes.
          if (
            editor.scene.size >= 64 &&
            ["pen", "highlighter", "shape"].includes(editor.toolState.tool)
          ) {
            this._button.label = "Clear or undo";
            return Clutter.EVENT_STOP;
          }
          const pointerType = event.get_device_tool() ? "pen" : "mouse";
          if (editor.scene.size >= 64 && editor.toolState.tool === "text" && !editor.editingText) {
            if (!editor.doubleClick(point)) this._button.label = "Clear or undo";
            return Clutter.EVENT_STOP;
          }
          editor.pointerDown(point, { pointerType, shift });
          this._drawing = editor.isActive;
          this._button.label = "Stop · Esc";
        } else {
          editor.setShift(shift);
          editor.pointerMove([point]);
          if (editor.liveStroke?.points.length >= 2048) {
            editor.pointerUp(now());
            this._stop();
          }
        }
      }
      this._canvas.queue_repaint();
      return Clutter.EVENT_STOP;
    } catch (error) {
      this._stop();
      console.error(error);
      return Clutter.EVENT_PROPAGATE;
    }
  }

  _paint() {
    const ctx = this._canvas.get_context();
    try {
      this._renderer.paint(ctx, this._editor, now());
    } catch (error) {
      this._stop();
      console.error(error);
    } finally {
      ctx.$dispose();
    }
  }
}
