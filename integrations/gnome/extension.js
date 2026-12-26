import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import St from "gi://St";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";

export default class DigiPenProbe extends Extension {
  enable() {
    this._points = [];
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
      Main.layoutManager.addTopChrome(this._canvas, { affectsInputRegion: false });
      Main.layoutManager.addTopChrome(this._input);
      Main.layoutManager.addTopChrome(this._button);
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
    this._button?.destroy();
    this._input?.destroy();
    this._input = null;
    this._canvas?.destroy();
    this._canvas = this._button = null;
    this._points = [];
  }

  _position() {
    this._stop();
    this._points = [];
    const monitor = Main.layoutManager.primaryMonitor;
    if (!monitor) {
      this._button.hide();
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
    this._button.set_position(x + 16, y + Main.panel.height + 12);
    this._button.show();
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
    this._drawing = false;
    if (this._key) global.stage.disconnect(this._key);
    if (this._timer) GLib.Source.remove(this._timer);
    this._key = this._timer = 0;
    if (this._button) this._button.label = "DigiPen · Draw";
  }

  _event(event) {
    if (!this._input.reactive) return Clutter.EVENT_PROPAGATE;
    try {
      const type = event.type();
      if (type === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1) {
        this._points = [];
        this._drawing = true;
        this._button.label = event.get_device_tool() ? "Stop · Tablet" : "Stop · Pointer";
      } else if (type === Clutter.EventType.BUTTON_RELEASE) {
        this._drawing = false;
      } else if (type !== Clutter.EventType.MOTION) {
        return Clutter.EVENT_PROPAGATE;
      }
      if (this._drawing) {
        const [ok, x, y] = this._canvas.transform_stage_point(...event.get_coords());
        if (ok) {
          this._points.push([x, y]);
          if (this._points.length > 512) this._points.shift();
          this._canvas.queue_repaint();
        }
      }
      return Clutter.EVENT_STOP;
    } catch (error) {
      this._stop();
      console.error(error);
      return Clutter.EVENT_PROPAGATE;
    }
  }

  _paint() {
    if (!this._points.length) return;
    const ctx = this._canvas.get_context();
    try {
      ctx.setSourceRGBA(0.95, 0.23, 0.14, 1);
      ctx.setLineWidth(4);
      ctx.moveTo(...this._points[0]);
      for (const point of this._points) ctx.lineTo(...point);
      ctx.stroke();
    } finally {
      ctx.$dispose();
    }
  }
}
