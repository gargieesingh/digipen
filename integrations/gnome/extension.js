import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import St from "gi://St";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";

import {
  Editor,
  LocalHistory,
  elementOutline,
  nextInkColor,
  nextInkWidth,
  strokeOutline,
  HIGHLIGHTER_OPACITY,
} from "./ink.js";

const now = () => GLib.get_monotonic_time() / 1000;

export default class DigiPenProbe extends Extension {
  enable() {
    this._history = new LocalHistory();
    this._editor = new Editor({ onCommit: ({ id }) => this._history.record(id) }, { now });
    this._paths = new WeakMap();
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
          this._editor.pointerUp(now());
          this._drawing = false;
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
      action("Color", () => {
        const state = editor.toolState;
        editor.setToolState({ ...state, color: nextInkColor(state.color) });
      });
      action("Size", () => editor.setToolState(nextInkWidth(editor.toolState)));
      action("Undo", () => this._history.undo(editor));
      action("Redo", () => this._history.redo(editor));
      action("Clear", () => editor.clearAll());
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
    this._editor = this._history = this._paths = null;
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
        if (
          event.type() === Clutter.EventType.KEY_PRESS &&
          event.get_key_symbol() === Clutter.KEY_Escape
        ) {
          this._stop();
          return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
      });
      this._button.label = "Stop · Esc";
      this._input.show();
      this._input.reactive = true;
    } catch (error) {
      this._stop();
      console.error(error);
    }
  }

  _stop() {
    if (this._input) {
      this._input.reactive = false;
      this._input.hide();
    }
    const finish = this._drawing;
    this._drawing = false;
    if (this._key) global.stage.disconnect(this._key);
    if (this._timer) GLib.Source.remove(this._timer);
    this._key = this._timer = 0;
    if (this._button) this._button.label = "DigiPen · Draw";
    if (finish) {
      this._editor?.pointerUp(now());
      this._canvas?.queue_repaint();
    }
  }

  _event(event) {
    if (!this._input.reactive) return Clutter.EVENT_PROPAGATE;
    try {
      const type = event.type();
      const editor = this._editor;
      if (type === Clutter.EventType.BUTTON_RELEASE && event.get_button() === 1) {
        if (this._drawing) editor.pointerUp(now());
        this._drawing = false;
      } else {
        const down = type === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1;
        if (!down && (type !== Clutter.EventType.MOTION || !this._drawing)) {
          return Clutter.EVENT_PROPAGATE;
        }
        const [ok, x, y] = this._canvas.transform_stage_point(...event.get_coords());
        if (!ok) return Clutter.EVENT_STOP;
        const point = { x, y, pressure: 0.5, time: now() };
        if (down) {
          // Bound work on the Shell thread without silently dropping older strokes.
          if (editor.scene.size >= 64 && editor.toolState.tool !== "eraser") {
            this._button.label = "Clear or undo";
            return Clutter.EVENT_STOP;
          }
          const pointerType = event.get_device_tool() ? "pen" : "mouse";
          editor.pointerDown(point, { pointerType, shift: false });
          this._drawing = true;
          this._button.label = "Stop · Esc";
        } else {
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
      for (const item of this._editor.scene) {
        let outline = this._paths.get(item);
        if (!outline) {
          outline = elementOutline(item);
          this._paths.set(item, outline);
        }
        this._fill(ctx, outline, item.style.color, item.tool);
      }
      const live = this._editor.liveStroke;
      if (live) {
        const outline = strokeOutline(live.points, { ...live, complete: false });
        this._fill(ctx, outline, live.color, live.tool);
      }
    } catch (error) {
      this._stop();
      console.error(error);
    } finally {
      ctx.$dispose();
    }
  }

  _fill(ctx, outline, color, tool) {
    if (!outline.length) return;
    const rgb = color
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16) / 255);
    ctx.setSourceRGBA(...rgb, tool === "highlighter" ? HIGHLIGHTER_OPACITY : 1);
    ctx.moveTo(...outline[0]);
    for (const point of outline) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  }
}
