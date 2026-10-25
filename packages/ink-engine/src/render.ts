import type { LiveStroke } from "./editor";
import type { Scene } from "./scene";
import { elementOutline, outlineToSvgPath, strokeOutline } from "./smoothing";
import type { Element, StrokeElement } from "./types";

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

/** Draws one committed element. */
export function drawElement(ctx: CanvasRenderingContext2D, element: Element): void {
  if (element.kind === "stroke") {
    fillStroke(ctx, strokePath(element), element.tool, element.style.color);
  }
}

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
