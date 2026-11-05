import {
  bboxOfPoints,
  distanceBetweenSegments,
  distanceToSegment,
  pointInPolygon,
} from "./geometry";
import type { BBox, ShapeElement, ShapeKind, Vec2 } from "./types";

/** Line and arrow angles snap to multiples of this while Shift is held. */
const SNAP_ANGLE = Math.PI / 12; // 15°
/** Points used to approximate an ellipse. */
const ELLIPSE_SEGMENTS = 72;

/** Closed shapes can be filled; lines and arrows cannot. */
export function isClosedShape(shape: ShapeKind): boolean {
  return shape !== "line" && shape !== "arrow";
}

/**
 * Applies the shape's constraints to a drag from `from` to `to`: squares (and Shift-held
 * rectangles, circles and triangles) get equal sides; Shift snaps lines and arrows to 15°.
 */
export function constrainShape(shape: ShapeKind, from: Vec2, to: Vec2, shift: boolean): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (shape === "line" || shape === "arrow") {
    if (!shift) return to;
    const length = Math.hypot(dx, dy);
    const angle = Math.round(Math.atan2(dy, dx) / SNAP_ANGLE) * SNAP_ANGLE;
    return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
  }
  if (shape === "square" || shift) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return { x: from.x + Math.sign(dx || 1) * side, y: from.y + Math.sign(dy || 1) * side };
  }
  return to;
}

function box(from: Vec2, to: Vec2) {
  return {
    minX: Math.min(from.x, to.x),
    minY: Math.min(from.y, to.y),
    maxX: Math.max(from.x, to.x),
    maxY: Math.max(from.y, to.y),
  };
}

/** Arrowhead length for a given line width. */
export function arrowHeadLength(width: number): number {
  return Math.max(12, width * 4);
}

/** The arrowhead triangle (tip first) for an arrow from `from` to `to`. */
export function arrowHead(from: Vec2, to: Vec2, width: number): [Vec2, Vec2, Vec2] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const length = Math.min(arrowHeadLength(width), Math.hypot(to.x - from.x, to.y - from.y));
  const spread = Math.PI / 7;
  return [
    to,
    { x: to.x - length * Math.cos(angle - spread), y: to.y - length * Math.sin(angle - spread) },
    { x: to.x - length * Math.cos(angle + spread), y: to.y - length * Math.sin(angle + spread) },
  ];
}

/**
 * The shape's outline as a polygon (closed shapes) or polyline (line and arrow shaft).
 * For arrows this is only the shaft, which ends where the head begins.
 */
export function shapeOutline(shape: ShapeKind, from: Vec2, to: Vec2, width: number): Vec2[] {
  const b = box(from, to);
  switch (shape) {
    case "rectangle":
    case "square":
      return [
        { x: b.minX, y: b.minY },
        { x: b.maxX, y: b.minY },
        { x: b.maxX, y: b.maxY },
        { x: b.minX, y: b.maxY },
      ];
    case "circle": {
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      const rx = (b.maxX - b.minX) / 2;
      const ry = (b.maxY - b.minY) / 2;
      return Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => {
        const a = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
        return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
      });
    }
    case "triangle":
      return [
        { x: (b.minX + b.maxX) / 2, y: b.minY },
        { x: b.maxX, y: b.maxY },
        { x: b.minX, y: b.maxY },
      ];
    case "line":
      return [from, to];
    case "arrow": {
      const [, left, right] = arrowHead(from, to, width);
      const base = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
      return [from, base];
    }
  }
}

/** Bounding box including the line width and arrowhead. */
export function shapeBBox(shape: ShapeKind, from: Vec2, to: Vec2, width: number): BBox {
  const points = shapeOutline(shape, from, to, width);
  if (shape === "arrow") points.push(...arrowHead(from, to, width));
  return bboxOfPoints(points, width / 2 + 1);
}

/** Segments of the outline (closing the polygon for closed shapes, plus the arrowhead). */
function outlineSegments(element: ShapeElement): [Vec2, Vec2][] {
  const { shape, from, to, style } = element;
  const points = shapeOutline(shape, from, to, style.width);
  const segments: [Vec2, Vec2][] = [];
  for (let i = 1; i < points.length; i++) segments.push([points[i - 1]!, points[i]!]);
  if (isClosedShape(shape) && points.length > 2)
    segments.push([points[points.length - 1]!, points[0]!]);
  if (shape === "arrow") {
    const [tip, left, right] = arrowHead(from, to, style.width);
    segments.push([tip, left], [left, right], [right, tip]);
  }
  return segments;
}

/** True if the segment `a`–`b` with the given radius touches the shape's ink. */
export function shapeTouches(element: ShapeElement, a: Vec2, b: Vec2, radius: number): boolean {
  const reach = radius + element.style.width / 2;
  if (element.filled && isClosedShape(element.shape)) {
    const polygon = shapeOutline(element.shape, element.from, element.to, element.style.width);
    if (pointInPolygon(a, polygon) || pointInPolygon(b, polygon)) return true;
  }
  return outlineSegments(element).some(([p, q]) =>
    a.x === b.x && a.y === b.y
      ? distanceToSegment(a, p, q) <= reach
      : distanceBetweenSegments(a, b, p, q) <= reach,
  );
}
