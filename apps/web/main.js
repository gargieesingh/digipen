import "./landscape.js";
import {
  Editor,
  LocalHistory,
  drawLaser,
  drawLiveStroke,
  drawShape,
  drawScene,
  clearCanvas,
} from "@digipen/ink-engine";
const $ = (selector) => document.querySelector(selector);
const icons = {
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  pen: "M4 16 16 4q2-2 4 0t0 4L8 20l-6 2zM14 6l4 4M4 16l4 4",
  marker: "M15 2 4 13l7 7L22 9M6 15l-4 4 3 3 4-4M14 21h8",
  arrow: "M4 20 20 4M8 4h12v12",
  laser: "M11 2Q10 11 2 12q8 1 9 10 1-9 9-10-8-1-9-10ZM19 2v5m-2.5-2.5h5",
  eraser: "M3 13 14 2l8 8-11 11H8l-5-5zM7 9l8 8M10 21h11",
  undo: "M9 4 3 10l6 6M3 10h12a6 6 0 0 1 0 12",
  clear: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
};
for (const el of document.querySelectorAll("[data-icon]")) {
  el.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${icons[el.dataset.icon]}"/></svg>`;
  if (el.title) el.setAttribute("aria-label", el.title);
}
const dialog = $("dialog");
for (const button of document.querySelectorAll("[data-get]"))
  button.onclick = () => dialog.showModal();
$("#practice").onclick = () => {
  dialog.close();
  $("#play").scrollIntoView();
};

const canvas = $("canvas");
const ctx = canvas.getContext("2d");
let history, editor, pointer, frame;
function schedule() {
  frame ??= requestAnimationFrame((now) => {
    frame = undefined;
    clearCanvas(ctx);
    drawScene(ctx, editor.scene);
    if (editor.liveStroke) drawLiveStroke(ctx, editor.liveStroke);
    if (editor.liveShape) drawShape(ctx, editor.liveShape);
    if (editor.laser.prune(now)) {
      drawLaser(ctx, editor.laser, now);
      schedule();
    }
  });
}
function choose(tool, color) {
  editor.setToolState({ ...editor.toolState, tool, color, shape: "arrow" });
  for (const el of document.querySelectorAll("[data-tool], [data-color]")) {
    el.setAttribute("aria-pressed", String(el.dataset.tool === tool || el.dataset.color === color));
  }
}
const colors = {
  Black: "#171821",
  Red: "#f54844",
  Yellow: "#ffda35",
  Blue: "#345bff",
  White: "#ffffff",
};
for (const [name, color] of Object.entries(colors)) {
  const button = document.createElement("button");
  button.title = name;
  button.setAttribute("aria-label", name);
  button.dataset.color = color;
  button.style.setProperty("--swatch", color);
  button.onclick = () =>
    choose(
      ["laser", "eraser"].includes(editor.toolState.tool) ? "pen" : editor.toolState.tool,
      color,
    );
  $("#colors").append(button);
}
for (const el of document.querySelectorAll("[data-tool]"))
  el.onclick = () => choose(el.dataset.tool, editor.toolState.color);
function reset() {
  pointer = undefined;
  history = new LocalHistory();
  editor = new Editor({ onCommit: ({ id }) => history.record(id) });
  choose("pen", colors.Yellow);
  $("#example").style.visibility = "visible";
  schedule();
}
reset();
$("#reset").onclick = reset;
$("#undo").onclick = () => {
  history.undo(editor);
  schedule();
};
$("#clear").onclick = () => {
  editor.clearAll();
  editor.laser.clear();
  $("#example").style.visibility = "hidden";
  schedule();
};

// Keep ink anchored to the landscape when the viewport changes.
let scale = 1,
  offsetX = 0,
  offsetY = 0;
new ResizeObserver(() => {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  scale = Math.max(width / 1100, height / 530);
  offsetX = (width - 1100 * scale) / 2;
  offsetY = (height - 530 * scale) / 2;
  ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * offsetX, ratio * offsetY);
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
