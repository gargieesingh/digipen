// A captured browser window with DigiPen's toolbar and the real ink engine on top, driven by a
// fake clock.
// Every helper that takes time is a generator that yields once per video frame.
import {
  DEFAULT_TOOL_STATE,
  Editor,
  WIDTHS,
  clearCanvas,
  drawLaser,
  drawLiveStroke,
  drawScene,
  drawShape,
  widthToolFor,
} from "@digipen/ink-engine";
import {
  ArrowUpRight,
  ChevronLeft,
  Circle,
  Cloud,
  Diamond,
  GripVertical,
  Minus,
  Mouse,
  PanelRight,
  PenLine,
  Square,
  SquareMousePointer,
  Triangle,
  X,
  createElement,
} from "lucide";

export const FRAME = 1000 / 15;
/** The window is 1104×621. The page starts below its tabs and address bar. */
export const TOP = 260 / 3;
const COLORS = ["#EF4444", "#FFFFFF", "#111827", "#FACC15", "#22C55E", "#FF7F27", "#3F48CC"];
const SHAPES = {
  cloud: Cloud,
  rectangle: Square,
  circle: Circle,
  triangle: Triangle,
  diamond: Diamond,
  line: Minus,
  arrow: ArrowUpRight,
};

export function html(markup) {
  const holder = document.createElement("template");
  holder.innerHTML = markup.trim();
  return holder.content.firstElementChild;
}
export function icon(node, size = 18) {
  if (typeof node === "string")
    return html(`<svg width="${size}" height="${size}"><use href="#glyph-${node}"/></svg>`);
  const svg = createElement(node);
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("stroke-width", "1.75");
  return svg;
}
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export class Desktop {
  now = 0;
  at = { x: 552, y: 330 };

  constructor(parent, site, tools = {}) {
    this.site = site;
    this.el =
      html(`<div class="desktop"><div class="chrome"><img src="./cap/${site}-window.png" /></div>
      <img class="page" /><canvas width="2208" height="1242"></canvas>
      <div class="tools"><div class="palette"></div><div class="popup" hidden></div></div>
      <svg class="arrow" width="19" height="27" viewBox="0 0 19 27"><path d="M1.5 1.5v20l4.7-4.4 3 7 3.5-1.5-3-6.8h6.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>
      <i class="tip"></i><div class="device" hidden></div></div>`);
    parent.append(this.el);
    this.ctx = this.$("canvas").getContext("2d");
    this.ctx.setTransform(2, 0, 0, 2, 0, 0);
    this.editor = new Editor({}, { now: () => this.now });
    this.state = { ...DEFAULT_TOOL_STATE, ...tools };
    this.drawing = true;
    this.toolbar();
    this.update();
    this.paint();
  }
  /** Shows another captured state of the page. */
  show(state) {
    this.$(".page").src = `./cap/${this.site}-${state}.png`;
  }
  /** The mouse hides the toolbar and works in the page. The pen brings the toolbar back. */
  use(device, label) {
    const pen = device === "pen";
    this.drawing = pen;
    this.$(".tools").hidden = !pen;
    const badge = this.$(".device");
    badge.hidden = !label;
    badge.className = "device " + device;
    badge.replaceChildren(icon(pen ? PenLine : Mouse, 22), label ?? "");
  }
  $(selector) {
    return this.el.querySelector(selector);
  }

  toolbar() {
    const bar = this.$(".palette");
    const add = (name, content) => {
      const button = document.createElement("button");
      button.dataset.name = name;
      button.append(content);
      bar.append(button);
    };
    const divider = () => bar.append(document.createElement("b"));
    add("grip", icon(GripVertical, 17));
    bar.lastChild.id = "grip";
    add("size", document.createElement("span"));
    divider();
    add("highlighter", icon("marker", 20));
    add("pen", icon("brush", 20));
    divider();
    add("color", html(`<span class="swatch"></span>`));
    divider();
    add("text", icon("type"));
    add("select", icon(SquareMousePointer, 21));
    add("shape", icon(Square));
    add("laser", icon("laser", 22));
    add("eraser", icon("eraser", 21));
    divider();
    add("undo", icon("undo", 16));
    add("clear", icon("trash", 17));
    divider();
    add("dock", icon(PanelRight));
    add("fold", icon(ChevronLeft));
    add("hide", icon(X));
  }
  update(patch = {}) {
    this.state = { ...this.state, ...patch };
    this.editor.setToolState(this.state);
    const { tool, color, shape, widths } = this.state;
    for (const button of this.el.querySelectorAll(".palette button"))
      button.setAttribute("aria-pressed", button.dataset.name === tool);
    this.$(".swatch").style.background = color;
    this.$('[data-name="shape"]').replaceChildren(icon(SHAPES[shape]));
    const key = widthToolFor(tool) ?? "pen";
    const dot = 4 + Math.max(0, WIDTHS[key].indexOf(widths[key])) * 3 + "px";
    Object.assign(this.$('[data-name="size"] span').style, { width: dot, height: dot });
  }

  paint() {
    const { ctx, editor } = this;
    clearCanvas(ctx);
    drawScene(ctx, editor.scene);
    if (editor.liveStroke) drawLiveStroke(ctx, editor.liveStroke);
    if (editor.liveShape) drawShape(ctx, editor.liveShape);
    if (editor.laser.prune(this.now)) drawLaser(ctx, editor.laser, this.now);
    const overTools = this.at.y < 54 || !this.$(".popup").hidden;
    const inking = this.drawing && !overTools;
    const place = `translate(${this.at.x}px, ${this.at.y}px)`;
    for (const [name, shown] of [
      [".arrow", !inking],
      [".tip", inking],
    ]) {
      this.$(name).style.transform = place;
      this.$(name).style.display = shown ? "" : "none";
    }
    // The app shows a dot for the laser and the system crosshair for the other tools.
    this.$(".tip").classList.toggle("laser", this.state.tool === "laser");
  }
  *frame() {
    this.now += FRAME;
    this.tick?.(this.now);
    this.paint();
    yield;
  }
  *wait(ms) {
    for (const end = this.now + ms; this.now < end;) yield* this.frame();
  }

  /** Moves the pointer along a slight arc, like a wrist does. */
  *move(x, y, ms = 0) {
    const from = this.at;
    const length = Math.hypot(x - from.x, y - from.y);
    const frames = Math.max(1, Math.round((ms || 200 + length * 0.9) / FRAME));
    for (let i = 1; i <= frames; i++) {
      const t = ease(i / frames);
      const bend = Math.sin(t * Math.PI) * length * 0.06;
      this.at = {
        x: from.x + (x - from.x) * t + ((y - from.y) / (length || 1)) * bend,
        y: from.y + (y - from.y) * t - ((x - from.x) / (length || 1)) * bend,
      };
      yield* this.frame();
    }
  }
  *press(x, y) {
    yield* this.move(x, y);
    yield* this.wait(280);
  }
  /** Moves to the middle of an element and presses it. */
  *click(selector) {
    const target = this.$(selector);
    const box = target.getBoundingClientRect();
    const desk = this.el.getBoundingClientRect();
    const scale = desk.width / 1104;
    yield* this.move(
      (box.x + box.width / 2 - desk.x) / scale,
      (box.y + box.height / 2 - desk.y) / scale,
    );
    yield* this.wait(100);
    target.classList.add("pressed");
    yield* this.wait(130);
    target.classList.remove("pressed");
  }
  *pick(tool) {
    yield* this.click(`[data-name="${tool}"]`);
    this.update({ tool });
    yield* this.wait(160);
  }
  *menu(name, items, choose) {
    yield* this.click(`[data-name="${name}"]`);
    const popup = this.$(".popup");
    popup.replaceChildren(...items);
    popup.hidden = false;
    const trigger = this.$(`[data-name="${name}"]`);
    popup.style.left = trigger.offsetLeft + 16 - popup.offsetWidth / 2 + "px";
    popup.style.top = "49px";
    yield* this.wait(200);
    yield* this.click(".popup .choice");
    choose();
    popup.hidden = true;
    yield* this.wait(130);
  }
  *color(value) {
    const items = COLORS.map((color) =>
      html(
        `<button class="${color === value ? "choice" : ""}"><span class="swatch" style="background:${color}"></span></button>`,
      ),
    );
    yield* this.menu("color", items, () => this.update({ color: value }));
  }
  *shape(shape) {
    const items = Object.entries(SHAPES).map(([name, node]) => {
      const button = html(`<button class="${name === shape ? "choice" : ""}"></button>`);
      button.append(icon(node));
      return button;
    });
    yield* this.menu("shape", items, () => this.update({ tool: "shape", shape }));
  }

  /** Draws through the points with the current tool at `speed` px per second. */
  *stroke(points, speed = 520) {
    const [first] = points;
    const gap = Math.hypot(first[0] - this.at.x, first[1] - this.at.y);
    yield* this.move(first[0], first[1], gap < 60 ? FRAME : 0);
    const lengths = [0];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = lengths.at(-1);
    const frames = Math.max(1, Math.round(((total / speed) * 1000) / FRAME));
    const sample = (t) => {
      // Slower at both ends of the line than in the middle.
      const distance = total * (t - Math.sin(2 * Math.PI * t) / 14);
      const i = Math.max(
        1,
        lengths.findIndex((l) => l >= distance - 1e-6),
      );
      const part = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      const [a, b] = [points[i - 1], points[i]];
      return {
        x: a[0] + (b[0] - a[0]) * part,
        y: a[1] + (b[1] - a[1]) * part,
        pressure: 0.36 + 0.24 * Math.sin(Math.PI * Math.min(1, t * 1.15)),
        time: this.now + t * frames * FRAME,
      };
    };
    const samples = Array.from({ length: frames * 8 + 1 }, (_, i) => sample(i / (frames * 8)));
    this.editor.pointerDown(samples[0], { pointerType: "pen", shift: false });
    for (let i = 0; i < frames; i++) {
      const batch = samples.slice(i * 8 + 1, i * 8 + 9);
      this.editor.pointerMove(batch);
      this.at = { x: batch.at(-1).x, y: batch.at(-1).y };
      if (i === frames - 1) this.editor.pointerUp();
      yield* this.frame();
    }
  }
  *write(strokes, speed = 330) {
    for (const stroke of strokes) yield* this.stroke(stroke, speed);
  }
}
