import { Editor, clearCanvas, drawLiveShape, drawLiveStroke, drawScene } from "@digipen/ink-engine";

type Host = Window & {
  webkit: { messageHandlers: { mode: { postMessage(message: string): void } } };
  setDrawing(active: boolean): void;
};
const host = window as unknown as Host;
const send = (message: string) => host.webkit.messageHandlers.mode.postMessage(message);
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d")!;
const bar = document.createElement("div");
bar.style.cssText = "position:fixed;top:0;left:0;display:flex;background:#172238;height:48px";
canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;touch-action:none";
document.body.style.cssText = "margin:0;overflow:hidden;user-select:none";
document.body.append(canvas, bar);
const history: string[] = [];
const editor = new Editor({
  onCommit(change) {
    history.push(change.id);
    if (history.length > 6) history.shift();
  },
});
let active = false;
let pointer: number | undefined;
let frame = 0;

function paint() {
  frame = 0;
  clearCanvas(ctx);
  drawScene(ctx, editor.scene);
  if (editor.liveStroke) drawLiveStroke(ctx, editor.liveStroke);
  if (editor.liveShape) drawLiveShape(ctx, editor.liveShape);
}

function invalidate() {
  if (!frame) frame = requestAnimationFrame(paint);
}

function resize() {
  canvas.width = Math.round(innerWidth * devicePixelRatio);
  canvas.height = Math.round(innerHeight * devicePixelRatio);
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  invalidate();
}

function cancel() {
  const id = pointer;
  pointer = undefined;
  if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  editor.cancel();
  invalidate();
}

function button(label: string, action: () => void) {
  const node = document.createElement("button");
  node.textContent = label;
  node.style.cssText =
    "width:70px;border:0;background:transparent;color:white;font:14px sans-serif";
  node.onclick = () => {
    cancel();
    action();
    invalidate();
  };
  bar.append(node);
  return node;
}

const toggle = button("Draw", () => send("toggle"));
button("Pen", () => editor.setToolState({ ...editor.toolState, tool: "pen" }));
button("Diamond", () => {
  editor.setToolState({ ...editor.toolState, tool: "shape", shape: "diamond" });
});
button("Undo", () => {
  const id = history.pop();
  if (id) editor.undo(id);
});
button("Clear", () => editor.clearAll());
button("Exit", () => send("exit"));

host.setDrawing = (enabled) => {
  cancel();
  active = enabled;
  toggle.textContent = enabled ? "Stop" : "Draw";
  toggle.style.background = enabled ? "#b42318" : "transparent";
};

function sample(event: PointerEvent) {
  return {
    x: event.clientX,
    y: event.clientY,
    pressure: event.pressure,
    time: event.timeStamp,
  };
}

canvas.onpointerdown = (event) => {
  if (!active || pointer !== undefined || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  pointer = event.pointerId;
  editor.pointerDown(sample(event), {
    pointerType: event.pointerType === "pen" ? "pen" : "mouse",
    shift: event.shiftKey,
  });
  invalidate();
};
canvas.onpointermove = (event) => {
  if (pointer !== event.pointerId) return;
  const batch = event.getCoalescedEvents?.() ?? [];
  const points = (batch.length ? batch : [event]).map(sample);
  if (points.some((p) => p.x < bar.offsetWidth && p.y < 48)) return cancel();
  editor.pointerMove(points);
  invalidate();
};
canvas.onpointerup = (event) => {
  if (pointer !== event.pointerId) return;
  pointer = undefined;
  editor.pointerUp();
  invalidate();
};
canvas.onpointercancel = canvas.onlostpointercapture = (event) => {
  if (pointer === event.pointerId) cancel();
};
window.addEventListener("resize", resize);
resize();
send("ready");
