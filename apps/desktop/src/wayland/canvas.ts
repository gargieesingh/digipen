import {
  Editor,
  clearCanvas,
  drawEraserCircle,
  LaserLayer,
  drawLiveShape,
  drawLiveStroke,
  drawScene,
  drawSelection,
  textFont,
  type ToolState,
} from "@digipen/ink-engine";
import { StrokeRelay, type Screen, type Segment } from "../overlay/strokeRelay";
import { crossesToolbar, type PixelRect } from "../overlay/toolbarProtection";
import { controls } from "./controls";
import { textField } from "./textField";
import { LocalHistory } from "./history";

type Host = Window & {
  webkit: { messageHandlers: { mode: { postMessage(message: string): void } } };
  configureDisplays(index: number, screens: Screen[]): void;
  receivePeer(message: string): void;
  enableText(): void;
  setDrawing(active: boolean, generation: number): void;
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
const history = new LocalHistory();
const laserLayer = new LaserLayer();
const editor: Editor = new Editor(
  {
    onCommit: ({ id }) => history.record(id),
    onTextEdit: (edit) => showText(edit),
  },
  {
    measureLine(line, size) {
      ctx.font = textFont(size);
      return ctx.measureText(line).width;
    },
  },
);
const showText = textField(editor, invalidate);
let active = false;
let pointer: number | undefined;
let previous = { x: 0, y: 0, time: 0, pressure: 0 };
let relay: StrokeRelay | undefined;
let remote: string | undefined;
let displayLabel = "";
let otherBars: PixelRect[] = [];
host.configureDisplays = (index, screens) => {
  const origin = screens[index]!.position;
  displayLabel = "overlay-" + index;
  otherBars = screens
    .filter((_, i) => i !== index)
    .map(({ position }) => {
      const x = position.x - origin.x,
        y = position.y - origin.y;
      return [x, y, x + 420, y + 92] as const;
    });
  // GDK's monitor geometry is already in logical pixels.
  relay = new StrokeRelay(
    async (target, segment) => {
      send("peer:" + JSON.stringify({ target, segment }));
    },
    screens,
    index,
  );
};
host.receivePeer = (message) => {
  if (!active || pointer !== undefined) return;
  const { target, segment, state } = JSON.parse(message) as {
    target?: string;
    segment?: Segment;
    state?: ToolState;
  };
  if (state) {
    finishContact();
    editor.setToolState(state);
    refreshControls();
    keyboard(state.tool === "text");
    return;
  }
  if (!segment || target !== displayLabel) return;
  if (segment.start && segment.points.length && editor.toolState.tool === segment.tool) {
    if (remote) finishContact();
    remote = segment.group;
    editor.pointerDown(segment.points.shift()!, segment.info);
  }
  if (remote !== segment.group) return;
  if (segment.points.length) editor.pointerMove(segment.points);
  if (segment.end) finishContact();
  invalidate();
};
let frame = 0;

function paint() {
  frame = 0;
  clearCanvas(ctx);
  const hidden = editor.editingText?.id;
  drawScene(ctx, editor.scene, hidden ? new Set([hidden]) : undefined);
  const stroke = editor.liveStroke;
  if (stroke) drawLiveStroke(ctx, stroke);
  const shape = editor.liveShape;
  if (shape) drawLiveShape(ctx, shape);
  if (editor.selectionBBox) drawSelection(ctx, editor.selectionBBox);
  const eraser = editor.liveEraser;
  if (eraser) drawEraserCircle(ctx, eraser.x, eraser.y, eraser.radius);
  laserLayer.paint(ctx, editor.laser, performance.now(), invalidate);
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

function finishContact() {
  const id = pointer;
  pointer = undefined;
  if (id !== undefined) void relay?.finish();
  remote = undefined;
  if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  editor.pointerUp();
  invalidate();
}

function finishEdit() {
  finishContact();
  if (editor.editingText) editor.commitText(editor.editingText.text);
}

function button(label: string, action: () => void) {
  const node = document.createElement("button");
  node.textContent = label;
  node.style.cssText =
    "width:70px;border:0;background:transparent;color:white;font:14px sans-serif";
  node.onclick = () => {
    finishEdit();
    action();
    invalidate();
  };
  bar.append(node);
  return node;
}

const toggle = button("Draw", () => send("toggle"));
button("Redo", () => history.redo(editor));
button("Delete", () => editor.deleteSelection());
button("Undo", () => history.undo(editor));
button("Clear", () => {
  editor.laser.clear();
  editor.clearAll();
});
button("Exit", () => send("exit"));

const keyboard = (on: boolean) => send(on ? "text" : "pointer");
const { panel, enableText, refreshControls } = controls(editor, finishEdit, keyboard);
panel.addEventListener("click", () => {
  if (relay) send("peer:" + JSON.stringify({ state: editor.toolState }));
});
host.enableText = enableText;
panel.style.display = "none";
document.body.append(panel);

host.setDrawing = (enabled, generation) => {
  finishEdit();
  active = enabled;
  panel.style.display = enabled ? "flex" : "none";
  toggle.textContent = enabled ? "Stop" : "Draw";
  toggle.style.background = enabled ? "#b42318" : "transparent";
  if (enabled) {
    send("active:" + generation);
    keyboard(editor.toolState.tool === "text");
  }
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
  if (remote) finishContact();
  canvas.setPointerCapture(event.pointerId);
  pointer = event.pointerId;
  previous = sample(event);
  const info = {
    pointerType: event.pointerType === "pen" ? "pen" : "mouse",
    shift: event.shiftKey,
  } as const;
  relay?.begin(editor.toolState.tool, info);
  editor.pointerDown(previous, info);
  invalidate();
};
canvas.onpointermove = (event) => {
  if (pointer !== event.pointerId) return;
  const batch = event.getCoalescedEvents?.() ?? [];
  const points = (batch.length ? batch : [event]).map(sample);
  const bounds = panel.getBoundingClientRect();
  const safe = [];
  const from = previous;
  const bars: PixelRect[] = [[0, 0, bounds.right, bounds.bottom], ...otherBars];
  for (const point of points) {
    if (crossesToolbar(previous, point, bars, 1)) break;
    previous = point;
    safe.push(point);
  }
  if (safe.length) {
    relay?.move(from, safe, 1);
    editor.pointerMove(safe);
  }
  if (safe.length < points.length) return finishContact();
  invalidate();
};
canvas.onpointerup = (event) => {
  if (pointer !== event.pointerId) return;
  finishContact();
};
canvas.onpointercancel = canvas.onlostpointercapture = (event) => {
  if (pointer === event.pointerId) finishContact();
};
window.addEventListener("resize", resize);
resize();
send("ready");
