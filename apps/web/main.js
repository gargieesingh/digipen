import desktop from "./coastal-trails.webp?inline";
import {
  Editor,
  drawSelection,
  WIDTHS,
  TOOLBAR_COLORS,
  widthToolFor,
  LocalHistory,
  drawLaser,
  drawLiveStroke,
  drawShape,
  drawScene,
  clearCanvas,
} from "@digipen/ink-engine";
const $ = (selector) => document.querySelector(selector);

import {
  createElement,
  Highlighter,
  PenLine,
  ChevronLeft,
  ChevronRight,
  Type,
  MousePointer2,
  Shapes,
  Sparkles,
  Eraser,
  Undo2,
  Trash2,
  X,
  Cloud,
  Square,
  Circle,
  Triangle,
  Diamond,
  Minus,
  ArrowUpRight,
  Github,
  Download,
} from "lucide";
function icon(node, size = 18) {
  let svg = createElement(node);
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("stroke-width", "1.75");
  return svg;
}
for (const el of document.querySelectorAll("[data-icon]"))
  el.append(icon({ Github, Download, Cloud, Diamond }[el.dataset.icon]));
$("#linux").onclick = () => $("dialog").showModal();
const files = JSON.parse(
  import.meta.env.VITE_ASSETS ||
    '["DigiPen_1.0.0_x64-setup.exe","DigiPen_1.0.0_amd64.deb","DigiPen-1.0.0-1.x86_64.rpm","DigiPen_1.0.0_amd64.AppImage"]',
);
for (const el of document.querySelectorAll("[data-file]")) {
  const file = files.find((name) => name.endsWith("." + el.dataset.file));
  if (!file) throw Error("Missing installer " + el.dataset.file);
  el.href =
    "https://github.com/gargieesingh/digipen/releases/download/v1.0.0/" + encodeURIComponent(file);
}
// Drop silent highlight.mp4, shapes.mp4 and laser.mp4 in recordings/ when available.
const clips = import.meta.glob("./recordings/*.mp4", { eager: true, import: "default" });
for (const block of document.querySelectorAll("[data-clip]")) {
  const src = clips["./recordings/" + block.dataset.clip + ".mp4"];
  if (src) {
    const video = document.createElement("video");
    video.src = src;
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    block.replaceChildren(video);
  }
}
$(".screen").src = desktop;
const canvas = $("canvas");
const ctx = canvas.getContext("2d");
let history, editor, pointer, frame;
function schedule() {
  frame ??= requestAnimationFrame((now) => {
    frame = undefined;
    clearCanvas(ctx);
    drawScene(ctx, editor.scene);
    if (editor.selectionBBox) drawSelection(ctx, editor.selectionBBox);
    $("#remove").hidden = !editor.selection.length;
    if (editor.liveStroke) drawLiveStroke(ctx, editor.liveStroke);
    if (editor.liveShape) drawShape(ctx, editor.liveShape);
    if (editor.laser.prune(now)) {
      drawLaser(ctx, editor.laser, now);
      schedule();
    }
  });
}

const bar = $(".palette"),
  panel = $("#shapes");
function button(parent, title, content, action) {
  const el = document.createElement("button");
  el.title = title;
  el.setAttribute("aria-label", title);
  el.append(content);
  el.onclick = action;
  parent.append(el);
  return el;
}
function divider() {
  bar.append(document.createElement("b"));
}
function update(patch = {}) {
  editor.setToolState({ ...editor.toolState, ...patch });
  const state = editor.toolState;
  const key = widthToolFor(state.tool) || "pen";
  for (const [i, el] of sizes.entries()) {
    const width = WIDTHS[key][i];
    el.title = width + "px " + key;
    el.setAttribute("aria-label", el.title);
    el.setAttribute("aria-pressed", state.widths[key] === width);
    el.onclick = () => update({ widths: { ...state.widths, [key]: width } });
  }
  for (const el of document.querySelectorAll(".tools [data-tool], [data-color], [data-shape]")) {
    el.setAttribute(
      "aria-pressed",
      el.dataset.tool === state.tool ||
        el.dataset.color === state.color ||
        el.dataset.shape === state.shape,
    );
  }
  fill.textContent = state.filled ? "Fill" : "Outline";
  fill.setAttribute("aria-pressed", state.filled);
  sketch.setAttribute("aria-pressed", state.sketch);
  panel.hidden = state.tool !== "shape";
  schedule();
}
const sizes = WIDTHS.pen.map((_, i) => {
  const dot = document.createElement("span");
  dot.style.width = dot.style.height = 3 + i * 3 + "px";
  const el = button(bar, "", dot);
  el.className = "size";
  return el;
});
function tool(name, title, node) {
  button(bar, title, icon(node), () => update({ tool: name })).dataset.tool = name;
}
divider();
tool("highlighter", "Highlighter", Highlighter);
tool("pen", "Pen", PenLine);
divider();
const colors = document.createElement("div");
colors.id = "colors";
button(bar, "Previous colors", icon(ChevronLeft, 14), () => colors.scrollBy(-120, 0));
bar.append(colors);
for (const { name, value } of TOOLBAR_COLORS) {
  const dot = document.createElement("span");
  dot.style.background = value;
  button(colors, name, dot, () => {
    editor.recolorSelection(value);
    update({ color: value });
  }).dataset.color = value;
}
button(bar, "More colors", icon(ChevronRight, 14), () => colors.scrollBy(120, 0));
divider();
tool("text", "Text", Type);
tool("select", "Select", MousePointer2);
tool("shape", "Shapes", Shapes);
tool("laser", "Laser pointer", Sparkles);
tool("eraser", "Eraser", Eraser);
button(bar, "Delete selection", icon(Trash2), () => {
  editor.deleteSelection();
  schedule();
}).id = "remove";
divider();
button(bar, "Undo", icon(Undo2), () => {
  history.undo(editor);
  schedule();
}).id = "undo";
button(bar, "Clear", icon(Trash2), () => {
  editor.clearAll();
  editor.laser.clear();
  schedule();
}).id = "clear";
divider();
button(bar, "Hide toolbar", icon(X), () => {
  $(".tools").hidden = true;
  $("#show").hidden = false;
  canvas.style.pointerEvents = "none";
});
$("#show").onclick = () => {
  $(".tools").hidden = false;
  $("#show").hidden = true;
  canvas.style.pointerEvents = "";
};
const fill = button(panel, "Toggle fill", "Outline", () =>
  update({ filled: !editor.toolState.filled }),
);
const sketch = button(panel, "Sketch", "Sketch", () =>
  update({ sketch: !editor.toolState.sketch }),
);
for (const [shape, node] of Object.entries({
  cloud: Cloud,
  square: Square,
  circle: Circle,
  triangle: Triangle,
  diamond: Diamond,
  line: Minus,
  arrow: ArrowUpRight,
})) {
  button(panel, shape, icon(node), () => update({ shape })).dataset.shape = shape;
}
function reset() {
  pointer = undefined;
  history = new LocalHistory();
  editor = new Editor({
    onCommit: ({ id }) => history.record(id),
    onTextEdit: (req) => {
      if (!req) return;
      const input = document.createElement("input");
      input.value = req.text;
      input.setAttribute("aria-label", "Annotation");
      Object.assign(input.style, {
        position: "absolute",
        left: Math.min(canvas.clientWidth - 150, req.at.x * scale) + "px",
        top: req.at.y * scale + "px",
        fontSize: req.fontSize * scale + "px",
        color: req.color,
        width: "150px",
      });
      input.onkeydown = (e) => {
        if (e.key === "Escape") input.value = req.text;
        if (["Enter", "Escape"].includes(e.key)) input.blur();
      };
      input.onblur = () => {
        input.remove();
        editor.commitText(input.value);
        schedule();
      };
      $(".board").append(input);
      input.focus();
    },
  });
  colors.scrollLeft = 0;
  $("#show").click();
  update({ shape: "arrow", color: "#EF4444" });
}
reset();
$("#reset").onclick = reset;
let scale = 1,
  offsetX = 0,
  offsetY = 0;
new ResizeObserver(() => {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  scale = width / 1030;
  ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
  schedule();
}).observe(canvas);
function point(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left - offsetX) / scale,
    y: (e.clientY - rect.top - offsetY) / scale,
    pressure: e.pressure,
    time: performance.now(),
  };
}
canvas.onpointerdown = (e) => {
  if (pointer !== undefined || e.button !== 0) return;
  pointer = e.pointerId;
  canvas.setPointerCapture(pointer);
  editor.pointerDown(point(e), { pointerType: e.pointerType, shift: e.shiftKey });
  schedule();
};
canvas.onpointermove = (e) => {
  if (pointer !== e.pointerId) return;
  const events = e.getCoalescedEvents?.();
  editor.pointerMove(events?.length ? events.map(point) : [point(e)]);
  schedule();
};
canvas.onlostpointercapture =
  canvas.onpointerup =
  canvas.onpointercancel =
    (e) => {
      if (pointer !== e.pointerId) return;
      pointer = undefined;
      editor.pointerUp();
      schedule();
    };
