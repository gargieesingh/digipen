import { HANDLE_SIZE, cornersOf, type LiveStroke } from "./editor";
import { LASER_COLOR, laserOpacity, type LaserTrail } from "./laser";
import type { Scene } from "./scene";
import { arrowHead, isClosedShape, shapeOutline } from "./shapes";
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

/** Draws a shape: outline (and fill) with round joins; arrows get a solid head. */
export function drawShape(ctx: CanvasRenderingContext2D, element: ShapeElement): void {
  const { shape, from, to, style, filled } = element;
  const points = shapeOutline(shape, from, to, style.width);
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.fillStyle = style.color;
  ctx.lineWidth = style.width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  if (isClosedShape(shape)) {
    ctx.closePath();
    if (filled) ctx.fill();
  }
  ctx.stroke();
  if (shape === "arrow") {
    const [tip, left, right] = arrowHead(from, to, style.width);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = Math.max(1, style.width / 2);
    ctx.stroke();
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
const LASER_WIDTH = 5;
/** The fade is drawn in this many opacity steps. */
const LASER_OPACITY_STEPS = 24;

/** Draws the laser trail, each segment faded by its age, with a soft red glow. */
export function drawLaser(ctx: CanvasRenderingContext2D, trail: LaserTrail, now: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = LASER_COLOR;
  ctx.shadowColor = LASER_COLOR;
  ctx.shadowBlur = 10;
  ctx.lineWidth = LASER_WIDTH;
  for (const stroke of trail.visible) {
    if (stroke.length === 1) {
      const p = stroke[0]!;
      ctx.globalAlpha = laserOpacity(p, now);
      ctx.beginPath();
      ctx.arc(p.x, p.y, LASER_WIDTH / 2, 0, Math.PI * 2);
      ctx.fillStyle = LASER_COLOR;
      ctx.fill();
      continue;
    }
    // Draw runs of (nearly) equal opacity as single paths, so overlapping round caps
    // between tiny segments do not show up as beads.
    let i = 1;
    while (i < stroke.length) {
      const level = Math.round(laserOpacity(stroke[i]!, now) * LASER_OPACITY_STEPS);
      ctx.beginPath();
      ctx.moveTo(stroke[i - 1]!.x, stroke[i - 1]!.y);
      while (
        i < stroke.length &&
        Math.round(laserOpacity(stroke[i]!, now) * LASER_OPACITY_STEPS) === level
      ) {
        ctx.lineTo(stroke[i]!.x, stroke[i]!.y);
        i++;
      }
      if (level > 0) {
        ctx.globalAlpha = level / LASER_OPACITY_STEPS;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** The laser dot that follows the pointer while hovering. */
export function drawLaserDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = LASER_COLOR;
  ctx.shadowColor = LASER_COLOR;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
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
