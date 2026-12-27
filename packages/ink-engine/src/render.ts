import { HANDLE_SIZE, cornersOf, type LiveStroke } from "./editor";
import { LASER_COLOR, type LaserPoint, type LaserTrail } from "./laser";
import { pencilRetraces, pencilRibbon, pencilTrace } from "./pencil";
import { shapePlan } from "./shapePlan";
import type { Scene } from "./scene";
import { arrowHead } from "./shapes";
import { elementOutline, outlineToSvgPath, strokeOutline } from "./smoothing";
import { TEXT_LINE_HEIGHT, textFont, textLines } from "./text";
import type { BBox, Element, ShapeElement, StrokeElement, TextElement } from "./types";

/** Highlighter ink opacity. The stroke is filled as one shape, so overlaps never darken. */
export const HIGHLIGHTER_OPACITY = 0.35;

/** Elements are immutable once committed, so their paths are cached by identity. */
const pathCache = new WeakMap<Element, Path2D>();

function strokePath(element: StrokeElement): Path2D {
  let path = pathCache.get(element);
  if (!path) {
    path = new Path2D(outlineToSvgPath(elementOutline(element)));
    pathCache.set(element, path);
  }
  return path;
}

function fillStroke(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  tool: StrokeElement["tool"],
  color: string,
): void {
  ctx.save();
  ctx.globalAlpha = tool === "highlighter" ? HIGHLIGHTER_OPACITY : 1;
  ctx.fillStyle = color;
  ctx.fill(path);
  ctx.restore();
}

/** Trace points as a canvas path, optionally closing the silhouette. */
function tracePath(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
  closed: boolean,
): void {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  if (closed) ctx.closePath();
}

/** Paint the continuous variable-width silhouette rather than joining many little strokes. */
function pressureStroke(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
  closed: boolean,
  width: number,
  accent = false,
): void {
  if (points.length < 2) return;
  const [left, right] = pencilRibbon(points, closed, width, accent);
  if (closed) {
    tracePath(ctx, left, true);
    right.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill("evenodd");
  } else {
    tracePath(ctx, [...left, ...right.reverse()], true);
    ctx.fill();
  }
}

/** One confident pencil contour with occasional light, tapered retracing. */
function pencilStroke(
  ctx: CanvasRenderingContext2D,
  trace: readonly { x: number; y: number }[],
  closed: boolean,
  width: number,
): void {
  pressureStroke(ctx, trace, closed, width);
  ctx.globalAlpha = 0.9;
  for (const accent of pencilRetraces(trace, closed, width)) {
    pressureStroke(ctx, accent, false, width * 0.44, true);
  }
  ctx.globalAlpha = 1;
}

/** Draws a pencil-like shape while keeping its geometry and arrow bindings stable. */
export function drawShape(ctx: CanvasRenderingContext2D, element: ShapeElement): void {
  const { shape, from, to, style, filled } = element;
  const { closed, trace, marks } = shapePlan(element);
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.fillStyle = style.color;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (closed && element.sketch) {
    ctx.save();
    tracePath(ctx, trace, true);
    ctx.clip();
    for (const mark of marks) {
      ctx.globalAlpha = mark.opacity;
      ctx.lineWidth = mark.width;
      ctx.beginPath();
      ctx.moveTo(mark.start.x, mark.start.y);
      ctx.quadraticCurveTo(mark.control.x, mark.control.y, mark.end.x, mark.end.y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (closed && filled) {
    tracePath(ctx, trace, true);
    ctx.fill();
  }
  pencilStroke(ctx, trace, closed, style.width);
  if (shape === "arrow") {
    const head = arrowHead(from, to, style.width);
    const headTrace = pencilTrace(head, true, style.width / 2);
    tracePath(ctx, headTrace, true);
    ctx.fill();
    pencilStroke(ctx, headTrace, true, Math.max(1, style.width / 2));
  }
  ctx.restore();
}

/** Draws a block of text from its top-left corner. */
export function drawText(ctx: CanvasRenderingContext2D, element: TextElement): void {
  ctx.save();
  ctx.font = textFont(element.fontSize);
  ctx.fillStyle = element.style.color;
  ctx.textBaseline = "top";
  const lineHeight = element.fontSize * TEXT_LINE_HEIGHT;
  // Center each line within its line box, like the text box shown while typing.
  const offset = (lineHeight - element.fontSize) / 2;
  textLines(element.text).forEach((line, i) => {
    ctx.fillText(line, element.at.x, element.at.y + offset + i * lineHeight);
  });
  ctx.restore();
}

/** Draws one committed element. */
export function drawElement(ctx: CanvasRenderingContext2D, element: Element): void {
  switch (element.kind) {
    case "stroke":
      fillStroke(ctx, strokePath(element), element.tool, element.style.color);
      break;
    case "shape":
      drawShape(ctx, element);
      break;
    case "text":
      drawText(ctx, element);
      break;
  }
}

/** Draws a shape that is still being dragged out (same look as the final shape). */
export const drawLiveShape = drawShape;

/** Draws the stroke that is still being drawn. */
export function drawLiveStroke(ctx: CanvasRenderingContext2D, stroke: LiveStroke): void {
  const outline = strokeOutline(stroke.points, {
    tool: stroke.tool,
    width: stroke.width,
    smoothing: stroke.smoothing,
    complete: false,
  });
  fillStroke(ctx, new Path2D(outlineToSvgPath(outline)), stroke.tool, stroke.color);
}

/** Width of the laser trail in CSS pixels. */
const LASER_WIDTH = 3;
function laserPath(ctx: CanvasRenderingContext2D, stroke: readonly LaserPoint[], offset: number) {
  const first = stroke[offset];
  const last = stroke[stroke.length - 1];
  if (!first || !last) return false;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = offset + 1; i < stroke.length - 1; i++) {
    const p = stroke[i]!;
    const next = stroke[i + 1]!;
    ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
  }
  ctx.lineTo(last.x + (stroke.length === 1 ? 0.01 : 0), last.y);
  return true;
}

/** Continuous white-hot laser strokes with a red edge and glow. */
export function drawLaser(ctx: CanvasRenderingContext2D, trail: LaserTrail, now: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.globalAlpha = trail.opacity(now);
  for (const stroke of trail.visible) {
    if (!laserPath(ctx, stroke, 0)) continue;
    ctx.shadowColor = LASER_COLOR;
    ctx.shadowBlur = 7;
    ctx.strokeStyle = LASER_COLOR;
    ctx.lineWidth = LASER_WIDTH + 3;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = LASER_WIDTH;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Canvas hosts cache the full-opacity trail. Only new samples incur a path
 * build and shadow blur. During fade the entire drawing is one bitmap blit.
 * Shell uses drawLaser directly and does not need a DOM.
 */
export class LaserLayer {
  private buffer?: CanvasRenderingContext2D;
  private first?: readonly LaserPoint[];
  private index = 0;
  private count = 0;
  private scale = 0;
  private timer?: ReturnType<typeof setTimeout>;

  dispose() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.buffer = undefined;
    this.first = undefined;
    this.index = this.count = 0;
  }

  paint(ctx: CanvasRenderingContext2D, trail: LaserTrail, now: number, invalidate: () => void) {
    clearTimeout(this.timer);
    if (!trail.prune(now)) {
      this.dispose();
      return;
    }
    const delay = trail.nextFrameDelay(now);
    if (delay === 0) invalidate();
    else if (delay !== null) this.timer = setTimeout(invalidate, delay);
    const { width, height } = ctx.canvas;
    const scale = ctx.getTransform().a;
    const strokes = trail.visible;
    if (
      !this.buffer ||
      this.first !== strokes[0] ||
      this.scale !== scale ||
      this.buffer.canvas.width !== width ||
      this.buffer.canvas.height !== height
    ) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      this.buffer = canvas.getContext("2d") ?? undefined;
      if (!this.buffer) {
        drawLaser(ctx, trail, now);
        return;
      }
      this.scale = scale;
      this.buffer.setTransform(scale, 0, 0, scale, 0, 0);
      this.buffer.lineCap = this.buffer.lineJoin = "round";
      this.first = strokes[0];
      this.index = this.count = 0;
    }
    const layer = this.buffer;
    while (this.index < strokes.length) {
      const stroke = strokes[this.index]!;
      if (stroke.length > this.count && laserPath(layer, stroke, Math.max(0, this.count - 1))) {
        // Keep the new white core on top at joins. Composite its red halo
        // behind existing pixels instead of covering the previous segment.
        layer.save();
        layer.strokeStyle = "#FFFFFF";
        layer.lineWidth = LASER_WIDTH;
        layer.stroke();
        layer.globalCompositeOperation = "destination-over";
        layer.shadowColor = layer.strokeStyle = LASER_COLOR;
        layer.shadowBlur = 7;
        layer.lineWidth = LASER_WIDTH + 3;
        layer.stroke();
        layer.restore();
        this.count = stroke.length;
      }
      if (this.index === strokes.length - 1) break;
      this.index++;
      this.count = 0;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = trail.opacity(now);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
  }
}

/** A white-hot dot with the same red rim as the trail. */
export function drawLaserDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = LASER_COLOR;
  ctx.shadowColor = LASER_COLOR;
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws the eraser outline: dark and light rings so it shows on any background. */
export function drawEraserCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(x, y, radius + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(38,38,38,0.85)";
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

const SELECTION_COLOR = "#2563EB";

/** Dashed outline around the selection with square resize handles at its corners. */
export function drawSelection(ctx: CanvasRenderingContext2D, box: BBox): void {
  ctx.save();
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
  ctx.setLineDash([]);
  ctx.fillStyle = "#FFFFFF";
  const half = HANDLE_SIZE / 2;
  for (const c of Object.values(cornersOf(box))) {
    ctx.fillRect(c.x - half, c.y - half, HANDLE_SIZE, HANDLE_SIZE);
    ctx.strokeRect(c.x - half, c.y - half, HANDLE_SIZE, HANDLE_SIZE);
  }
  ctx.restore();
}

/** Draws every element in z-order, skipping `hidden` ids. */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  hidden?: ReadonlySet<string>,
): void {
  for (const element of scene) {
    if (!hidden?.has(element.id)) drawElement(ctx, element);
  }
}

/** Clears the whole canvas regardless of the current transform. */
export function clearCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}
