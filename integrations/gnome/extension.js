import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import St from "gi://St";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";

import { Editor, LocalHistory, DEFAULT_PRESSURE, TEXT_LINE_HEIGHT } from "./ink.js";
import { createToolbar } from "./toolbar.js";

import { InkRenderer, measureLine } from "./renderer.js";

const now = () => GLib.get_monotonic_time() / 1000;

// Inspect only events delivered to the explicitly enabled overlay. A mouse
// must never claim a tablet's pressure axis or take over a pen drag.
export function pressureOf(event, tool) {
  try {
    const flag = Clutter.InputAxisFlags?.PRESSURE;
    if (flag && tool.get_axes && !(tool.get_axes() & flag)) return DEFAULT_PRESSURE;
    // Introspection can expose the return array alone or alongside its length.
    const raw = event.get_axes?.();
    const axes = typeof raw?.[0]?.length === "number" ? raw[0] : raw;
    const pressure = axes?.[Clutter.InputAxis.PRESSURE];
    if (Number.isFinite(pressure) && pressure >= 0 && pressure <= 1) return pressure;
  } catch {
    // A binding or driver that cannot return axes must not abort the gesture.
  }
  return DEFAULT_PRESSURE;
}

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
      this._canvases = [];
      this._surface = new St.Widget({ reactive: false, layout_manager: new Clutter.FixedLayout() });
      this._input = new St.Widget({ reactive: false, visible: false });
      this._input.connect("event", (_, event) => this._event(event));
      const editor = this._editor;
      this._toolbar = createToolbar(editor, {
        run: (action) => {
          this._finish();
          this._commitLabel();
          this._cursor = null;
          action();
          this._redraw();
        },
        fit: () => this._fitToolbar(),
        toggle: () => this._toggle(),
        undo: () => this._history.undo(editor),
        redo: () => this._history.redo(editor),
        clear: () => {
          editor.clearAll();
          this._clearLaser();
        },
      });
      this._bar = this._toolbar.bar;
      this._button = this._toolbar.toggle;
      Main.layoutManager.addTopChrome(this._surface);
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
    this._bar = this._toolbar = null;
    this._input?.destroy();
    this._input = null;
    this._surface?.destroy();
    this._surface = this._button = this._display = null;
    this._canvases = [];
    this._editor = this._history = this._renderer = null;
  }

  _redraw() {
    for (const canvas of this._canvases ?? []) canvas.queue_repaint();
  }

  _position() {
    // Release first, including drafts and any active drag, even on unplug.
    this._stop();
    this._surface.destroy_all_children();
    this._canvases = [];
    const primary = Main.layoutManager.primaryMonitor;
    const screens = Main.layoutManager.monitors;
    if (!primary || !screens.length) {
      this._bar.hide();
      this._surface.hide();
      return;
    }
    const left = Math.min(...screens.map((s) => s.x));
    const top = Math.min(...screens.map((s) => s.y));
    const right = Math.max(...screens.map((s) => s.x + s.width));
    const bottom = Math.max(...screens.map((s) => s.y + s.height));
    for (const actor of [this._surface, this._input]) {
      actor.set_position(left, top);
      actor.set_size(right - left, bottom - top);
    }
    // One scene in logical stage units. Never allocate a Cairo buffer for the gaps.
    for (const screen of screens) {
      const canvas = new St.DrawingArea({ reactive: false });
      canvas.set_position(screen.x - left, screen.y - top);
      canvas.set_size(screen.width, screen.height);
      canvas.connect("repaint", () => this._paint(canvas, screen));
      this._surface.add_child(canvas);
      this._canvases.push(canvas);
    }
    this._surface.show();
    this._placeToolbar();
    this._bar.show();
    this._fitToolbar();
    this._redraw();
  }

  _placeToolbar(position = global.get_pointer()) {
    const [x, y] = position;
    this._display =
      Main.layoutManager.monitors.find(
        (m) => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height,
      ) ?? Main.layoutManager.primaryMonitor;
    if (!this._display) return;
    const offset = this._display === Main.layoutManager.primaryMonitor ? Main.panel.height : 0;
    this._bar.set_position(this._display.x + 8, this._display.y + offset + 8);
    this._fitToolbar();
  }

  _fitToolbar() {
    const primary = this._display;
    if (!primary) return;
    const [, natural] = this._bar.get_preferred_width(-1);
    const scale = Math.min(1, (primary.width - 16) / Math.max(1, natural));
    this._bar.set_scale(scale, scale);
  }

  _toggle() {
    if (!this._canvases.length) return;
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
      this._placeToolbar();
      this._input.show();
      this._input.reactive = true;
    } catch (error) {
      this._stop();
      console.error(error);
    }
  }

  _onKey(key, state) {
    if (this._entry) {
      if (global.stage.get_key_focus() !== this._entry.clutter_text) return Clutter.EVENT_PROPAGATE;
      if (key === Clutter.KEY_Escape) this._commitLabel(true);
      else if (key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) {
        if (state & Clutter.ModifierType.SHIFT_MASK) {
          const field = this._entry.clutter_text;
          field.delete_selection();
          field.insert_text("\n", field.get_cursor_position());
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
    this._redraw();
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
    const monitor =
      Main.layoutManager.monitors.find(
        (m) => at.x >= m.x && at.x < m.x + m.width && at.y >= m.y && at.y < m.y + m.height,
      ) ?? Main.layoutManager.primaryMonitor;
    const entry = new St.Entry({
      can_focus: true,
      style: `font-size: ${fontSize}px; font-family: Sans; color: ${color}; padding: 4px; border: 1px solid #6495ed;`,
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
      const height = Math.min(monitor.height / 2, lines.length * fontSize * TEXT_LINE_HEIGHT + 16);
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
    this._device = null;
    this._editor.pointerUp(now());
    const trail = this._editor.laser;
    if (!trail.visible.length || this._fade) return;
    this._fade = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 33, () => {
      const time = now();
      const alive = trail.prune(time);
      if (trail.opacity(time) < 1) this._redraw();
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
    this._cursor = null;
    this._finish();
    this._commitLabel();
    this._clearLaser();
    this._redraw();
  }

  _event(event) {
    if (!this._input.reactive) return Clutter.EVENT_PROPAGATE;
    try {
      const type = event.type();
      const editor = this._editor;
      if (this._drawing && this._device !== event.get_source_device?.())
        return Clutter.EVENT_PROPAGATE;
      if (!this._drawing && [Clutter.EventType.MOTION, Clutter.EventType.LEAVE].includes(type)) {
        const hadCursor = this._cursor;
        this._cursor = null;
        if (
          type === Clutter.EventType.MOTION &&
          ["laser", "eraser"].includes(editor.toolState.tool)
        ) {
          const [x, y] = event.get_coords();
          this._cursor = { x, y };
        }
        if (hadCursor || this._cursor) this._redraw();
        return Clutter.EVENT_PROPAGATE;
      }
      if (type === Clutter.EventType.BUTTON_RELEASE && event.get_button() === 1) {
        this._finish();
      } else {
        const down = type === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1;
        if (!down && (type !== Clutter.EventType.MOTION || !this._drawing)) {
          return Clutter.EVENT_PROPAGATE;
        }
        const [x, y] = event.get_coords();
        const pen = event.get_device_tool?.();
        const pressure =
          pen && editor.toolState.pressureEnabled ? pressureOf(event, pen) : DEFAULT_PRESSURE;
        const point = { x, y, pressure, time: now() };
        const shift = Boolean(event.get_state?.() & Clutter.ModifierType.SHIFT_MASK);
        if (editor.toolState.tool === "laser" && ++this._laserSamples > 2048) {
          this._stop();
          return Clutter.EVENT_STOP;
        }
        if (down) {
          this._cursor = null;
          // Bound work on the Shell thread without silently dropping older strokes.
          if (
            editor.scene.size >= 64 &&
            ["pen", "highlighter", "shape"].includes(editor.toolState.tool)
          ) {
            this._button.label = "Clear or undo";
            return Clutter.EVENT_STOP;
          }
          const pointerType = pen ? "pen" : "mouse";
          if (editor.scene.size >= 64 && editor.toolState.tool === "text" && !editor.editingText) {
            if (!editor.doubleClick(point)) this._button.label = "Clear or undo";
            return Clutter.EVENT_STOP;
          }
          editor.pointerDown(point, { pointerType, shift });
          this._drawing = editor.isActive;
          this._device = this._drawing ? event.get_source_device?.() : null;
          this._button.label = "Stop · Esc";
        } else {
          editor.setShift(shift);
          editor.pointerMove([point]);
          if (editor.liveStroke?.points.length >= 2048) {
            this._stop();
          }
        }
      }
      this._redraw();
      return Clutter.EVENT_STOP;
    } catch (error) {
      this._stop();
      console.error(error);
      return Clutter.EVENT_PROPAGATE;
    }
  }

  _paint(canvas, screen) {
    const ctx = canvas.get_context();
    try {
      ctx.translate(-screen.x, -screen.y);
      this._renderer.paint(ctx, this._editor, now(), this._cursor, screen);
    } catch (error) {
      if (this._input?.reactive) this._stop();
      console.error(error);
    } finally {
      ctx.$dispose();
    }
  }
}
