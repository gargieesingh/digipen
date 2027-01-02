import "./showcase.js";
import { version } from "../desktop/package.json";
import logo from "./digipen.png?inline";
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

import {
  createElement,
  Ellipsis,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  SquareMousePointer,
  PanelRight,
  PanelTop,
  X,
  Cloud,
  Square,
  Circle,
  Triangle,
  Diamond,
  Minus,
  ArrowUpRight,
  Maximize2,
  Github,
  Bug,
  Tag,
  Download,
  RotateCcw,
} from "lucide";
import symbols from "./toolbar.svg?raw";
import credits from "../desktop/public/toolbar-icons.txt?raw";
import dmLicense from "@fontsource-variable/dm-sans/LICENSE?raw";
import caveatLicense from "@fontsource/caveat/LICENSE?raw";
const sites = `Websites shown in the demos. DigiPen is not affiliated with them.
"Transformer (deep learning)", Wikipedia contributors, CC BY-SA 4.0. Diagram by dvgodoy, github.com/dvgodoy/dl-visuals, CC BY 4.0. Drawn on for the demo.
"Share of the population using the Internet", Our World in Data, CC BY 4.0. Drawn on for the demo.
Google Meet is a trademark of Google LLC. The call is an illustration with made-up people. Icons: Material Symbols, Apache License 2.0. Font: Google Sans Flex, SIL Open Font License 1.1.
Neural Network Playground, playground.tensorflow.org, Apache License 2.0.
The System Design Primer by Donne Martin, github.com/donnemartin/system-design-primer, CC BY 4.0. Drawn on for the demo.`;
const $ = (selector) => document.querySelector(selector);
$("link[rel=icon]").href = logo;
for (const img of document.querySelectorAll(".brand img")) img.src = logo;
document.body.insertAdjacentHTML("afterbegin", symbols);
$("#attribution pre").textContent = [sites, credits, dmLicense, caveatLicense].join("\n\n");
$("#credits").onclick = () => $("#attribution").showModal();
function icon(node, size = 18) {
  if (typeof node === "string") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    svg.innerHTML = '<use href="#glyph-' + node + '"/>';
    return svg;
  }
  const svg = createElement(node);
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("stroke-width", "1.75");
  return svg;
}
for (const el of document.querySelectorAll("[data-icon]"))
  el.append(
    icon({ Maximize2, X, Github, Bug, Tag, Download, ArrowUpRight, RotateCcw }[el.dataset.icon]),
  );
$("#linux").onclick = () => $("dialog").showModal();
const releases = "https://github.com/gargieesingh/digipen/releases/download/";
function setDownloads(urls) {
  const links = [...document.querySelectorAll("[data-file]")].map((el) => [
    el,
    urls.find((url) => url.startsWith(releases) && url.endsWith("." + el.dataset.file)),
  ]);
  // Switch every link together so a partial release never mixes versions.
  if (links.every(([, url]) => url)) for (const [el, url] of links) el.href = url;
}
// Works offline. The published release below takes over when GitHub is reachable.
setDownloads(
  [
    `DigiPen_${version}_x64-setup.exe`,
    `DigiPen_${version}_amd64.deb`,
    `DigiPen-${version}-1.x86_64.rpm`,
    `DigiPen_${version}_amd64.AppImage`,
  ].map((name) => releases + "v" + version + "/" + name),
);
fetch("https://api.github.com/repos/gargieesingh/digipen/releases/latest")
  .then((response) => (response.ok ? response.json() : Promise.reject()))
  .then(({ assets }) => setDownloads(assets.map((asset) => asset.browser_download_url)))
  .catch(() => {}); // Keep the built-in links.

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

const tools = $(".tools"),
  board = $(".board");
let vertical = false,
  compact = false,
  position,
  drag,
  active,
  pinned,
  timer;
function label(el, title) {
  el.title = title;
  el.setAttribute("aria-label", title);
}
function closePanel() {
  clearTimeout(timer);
  if (active) {
    active.popup.hidden = true;
    active.trigger.setAttribute("aria-expanded", false);
  }
  active = null;
  pinned = false;
}
function place() {
  if (tools.hidden) return;
  const w = board.clientWidth,
    h = board.clientHeight;
  const zoom = Math.min(1, (w - 8) / bar.offsetWidth, (h - 8) / bar.offsetHeight);
  const bw = bar.offsetWidth * zoom,
    bh = bar.offsetHeight * zoom;
  const clamp = (n, max) => Math.max(0, Math.min(n, max));
  const x = clamp(position?.x ?? (vertical ? w - bw - 5 : (w - bw) / 2), w - bw);
  const y = clamp(position?.y ?? (vertical ? (h - bh) / 2 : 5), h - bh);
  tools.style.transform = "scale(" + zoom + ")";
  tools.style.left = x + "px";
  tools.style.top = y + "px";
  if (!active) return;
  const { popup, trigger } = active;
  const pw = popup.offsetWidth * zoom,
    ph = popup.offsetHeight * zoom;
  // On narrow screens let the menu extend past the PDF instead of covering its trigger.
  const beside = vertical && Math.max(x, w - x - bw) > pw + 5;
  const px = beside
    ? x > pw + 5
      ? x - pw - 5
      : x + bw + 5
    : x + (trigger.offsetLeft + trigger.offsetWidth / 2) * zoom - pw / 2;
  const py = beside
    ? clamp(y + (trigger.offsetTop + trigger.offsetHeight / 2) * zoom - ph / 2, h - ph)
    : h - y - bh >= y
      ? y + bh + 5
      : y - ph - 5;
  popup.style.left = (clamp(px, w - pw) - x) / zoom + "px";
  popup.style.top = (py - y) / zoom + "px";
}
function menu(title, content, popup) {
  const trigger = button(bar, title, content, () => {
    if (popup === panel) update({ tool: "shape" });
    if (active?.popup === popup && pinned) closePanel();
    else open(true);
  });
  trigger.setAttribute("aria-expanded", false);
  trigger.setAttribute("aria-controls", popup.id);
  function open(pin) {
    closePanel();
    active = { trigger, popup };
    pinned = pin;
    popup.hidden = false;
    trigger.setAttribute("aria-expanded", true);
    place();
  }
  trigger.onpointerenter = (e) => {
    if (e.pointerType === "touch" || e.buttons) return;
    clearTimeout(timer);
    if (active?.popup !== popup) open(false);
  };
  popup.onpointerenter = () => clearTimeout(timer);
  popup.onpointerleave = trigger.onpointerleave = () => {
    if (!pinned) timer = setTimeout(closePanel, 160);
  };
  return trigger;
}
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".popup,[aria-expanded]")) closePanel();
  if (!bar.contains(e.target)) setMore(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    active?.trigger.focus();
    closePanel();
    if (more.getAttribute("aria-expanded") === "true") {
      setMore(false);
      more.focus();
    }
  }
});
const grip = button(bar, "Move toolbar", icon(GripVertical, 17));
grip.id = "grip";
grip.onpointerdown = (e) => {
  if (e.button !== 0) return;
  grip.setPointerCapture(e.pointerId);
  drag = { x: e.clientX - tools.offsetLeft, y: e.clientY - tools.offsetTop };
};
grip.onpointermove = (e) => {
  if (!drag) return;
  position = { x: e.clientX - drag.x, y: e.clientY - drag.y };
  place();
};
grip.onlostpointercapture = () => (drag = null);
const dot = document.createElement("span");
const sizeButton = menu("Tool size", dot, $("#sizes"));
const sizes = WIDTHS.pen.map((_, i) => {
  const mark = document.createElement("span");
  mark.style.width = mark.style.height = 4 + i * 3 + "px";
  return button($("#sizes"), "", mark);
});
function tool(name, title, node, size) {
  button(bar, title, icon(node, size), () => {
    closePanel();
    update({ tool: name, ...(name === "eraser" ? { eraserMode: "stroke" } : {}) });
  }).dataset.tool = name;
}
divider();
tool("highlighter", "Highlighter", "marker", 20);
tool("pen", "Pen", "brush", 20);
divider();
const swatch = document.createElement("span");
swatch.className = "swatch";
menu("Drawing color", swatch, $("#colors"));
for (const { name, value } of TOOLBAR_COLORS) {
  const chip = document.createElement("span");
  chip.className = "swatch";
  chip.style.background = value;
  button($("#colors"), name, chip, () => {
    editor.recolorSelection(value);
    closePanel();
    update({ color: value });
  }).dataset.color = value;
}
divider();
tool("text", "Text", "type", 18);
tool("select", "Select", SquareMousePointer, 21);
const shapes = {
  cloud: Cloud,
  rectangle: Square,
  circle: Circle,
  triangle: Triangle,
  diamond: Diamond,
  line: Minus,
  arrow: ArrowUpRight,
};
const shapeButton = menu("Shapes", icon(Square), panel);
shapeButton.dataset.tool = "shape";
tool("laser", "Laser pointer", "laser", 22);
tool("eraser", "Stroke eraser", "eraser", 21);
divider();
button(bar, "Delete selection", icon("trash", 17), () => {
  editor.deleteSelection();
  schedule();
}).id = "remove";
button(bar, "Undo", icon("undo", 16), () => {
  history.undo(editor);
  schedule();
}).id = "undo";
button(bar, "Clear all", icon("trash", 17), () => {
  editor.clearAll();
  editor.laser.clear();
  schedule();
}).id = "clear";
divider();
const dock = button(bar, "Dock on right", icon(PanelRight), () => {
  vertical = !vertical;
  layout();
});
const fold = button(bar, "Minimize toolbar", icon(ChevronLeft), () => {
  if (!compact) position = { x: tools.offsetLeft, y: tools.offsetTop };
  compact = !compact;
  layout(true);
});
fold.id = "fold";
function layout(keepPosition = false) {
  closePanel();
  setMore(false);
  if (!keepPosition) position = undefined;
  tools.classList.toggle("vertical", vertical);
  tools.classList.toggle("compact", compact);
  label(dock, vertical ? "Dock at top" : "Dock on right");
  dock.replaceChildren(icon(vertical ? PanelTop : PanelRight));
  label(fold, compact ? "Restore toolbar" : "Minimize toolbar");
  fold.replaceChildren(icon(compact ? ChevronRight : ChevronLeft));
  place();
}
const hide = button(bar, "Hide toolbar", icon(X), () => {
  $(".tools").hidden = true;
  $("#show").hidden = false;
  canvas.style.pointerEvents = "none";
});
// Keep one set of controls and tool state when the playground changes width.
const more = button(bar, "More tools", icon(Ellipsis), (event) => {
  closePanel();
  const open = more.getAttribute("aria-expanded") !== "true";
  setMore(open);
  if (open && event.detail === 0) bar.querySelector(".secondary").focus();
});
more.id = "more";
const secondary = [
  bar.querySelector('[data-tool="text"]'),
  bar.querySelector('[data-tool="select"]'),
  $("#remove"),
  $("#clear"),
  dock,
  fold,
  hide,
];
for (const control of secondary) control.classList.add("secondary");
function setMore(open) {
  more.setAttribute("aria-expanded", String(open));
}
bar.addEventListener("click", (event) => {
  if (!more.contains(event.target)) setMore(false);
});
$("#show").onclick = () => {
  $(".tools").hidden = false;
  $("#show").hidden = true;
  canvas.style.pointerEvents = "";
  place();
};
const fill = button(panel, "Toggle fill", "Outline", () =>
  update({ filled: !editor.toolState.filled }),
);
const sketch = button(panel, "Sketch", "Sketch", () =>
  update({ sketch: !editor.toolState.sketch }),
);

for (const [shape, node] of Object.entries(shapes)) {
  button(panel, shape, icon(node), () => {
    closePanel();
    update({ tool: "shape", shape });
  }).dataset.shape = shape;
}
function update(patch = {}) {
  editor.setToolState({ ...editor.toolState, ...patch });
  const state = editor.toolState;
  const key = widthToolFor(state.tool) || "pen";
  const width = state.widths[key];
  label(sizeButton, "Tool size (" + width + "px)");
  dot.style.width = dot.style.height = 4 + Math.max(0, WIDTHS[key].indexOf(width)) * 3 + "px";
  swatch.style.background = state.color;
  shapeButton.replaceChildren(icon(shapes[state.shape] ?? Square));
  for (const [i, el] of sizes.entries()) {
    const value = WIDTHS[key][i];
    label(el, value + "px " + key);
    el.setAttribute("aria-pressed", width === value);
    el.onclick = () => {
      closePanel();
      update({ widths: { ...state.widths, [key]: value } });
    };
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
  place();
  schedule();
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
  vertical = compact = false;
  $("#show").click();
  layout();
  update({ tool: "pen", shape: "rectangle", color: "#EF4444" });
}
new ResizeObserver(place).observe(bar);
reset();
$("#reset").onclick = reset;
let scale = 1,
  offsetX = 0,
  offsetY = 0;
new ResizeObserver(() => {
  place();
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
