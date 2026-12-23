import {
  bboxOfPoints,
  bboxContains,
  distance,
  distanceBetweenSegments,
  distanceToSegment,
  pointInPolygon,
} from "./geometry";
import type { Scene } from "./scene";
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

function mix(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Sample short quadratic corner curves; the same outline is used for drawing and hit testing. */
function roundedPolygon(vertices: Vec2[], radius: number): Vec2[] {
  const result: Vec2[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const corner = vertices[i]!;
    const previous = vertices[(i + vertices.length - 1) % vertices.length]!;
    const next = vertices[(i + 1) % vertices.length]!;
    const incoming = distance(corner, previous);
    const outgoing = distance(corner, next);
    // A tiny, stable variation makes the corners feel less mechanical without jitter.
    const softness = [1, 0.93, 1.05, 0.97][i % 4]!;
    const trim = Math.min(radius * softness, incoming / 4, outgoing / 4);
    if (trim === 0) {
      result.push(corner);
      continue;
    }
    const start = mix(corner, previous, trim / incoming);
    const end = mix(corner, next, trim / outgoing);
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      result.push(mix(mix(start, corner, t), mix(corner, end, t), t));
    }
  }
  return result;
}

/** A hand-shaped cloud silhouette, traced with smooth cubic curves in a unit box. */
function cloudOutline(b: BBox): Vec2[] {
  const segments = [
    [0.09, 0.94, 0, 0.82, 0, 0.65],
    [0, 0.48, 0.115, 0.35, 0.24, 0.38],
    [0.19, 0.16, 0.34, 0, 0.48, 0],
    [0.63, 0, 0.71, 0.11, 0.73, 0.23],
    [0.87, 0.13, 1, 0.27, 1, 0.43],
    [1, 0.52, 0.97, 0.58, 0.93, 0.6],
    [1, 0.68, 0.99, 0.83, 0.86, 0.9],
    [0.78, 0.95, 0.71, 0.96, 0.64, 0.91],
    [0.56, 0.99, 0.38, 1, 0.24, 0.92],
  ] as const;
  let start = { x: 0.24, y: 0.92 };
  const points: Vec2[] = [];
  for (const [x1, y1, x2, y2, x3, y3] of segments) {
    const c1 = { x: x1, y: y1 };
    const c2 = { x: x2, y: y2 };
    const end = { x: x3, y: y3 };
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const left = mix(mix(start, c1, t), mix(c1, c2, t), t);
      const right = mix(mix(c1, c2, t), mix(c2, end, t), t);
      const p = mix(left, right, t);
      points.push({
        x: b.minX + p.x * (b.maxX - b.minX),
        y: b.minY + p.y * (b.maxY - b.minY),
      });
    }
    start = end;
  }
  return points;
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
  const smallSide = Math.min(b.maxX - b.minX, b.maxY - b.minY);
  switch (shape) {
    case "rectangle":
    case "square":
      return roundedPolygon(
        [
          { x: b.minX, y: b.minY },
          { x: b.maxX, y: b.minY },
          { x: b.maxX, y: b.maxY },
          { x: b.minX, y: b.maxY },
        ],
        Math.min(12, smallSide * 0.09),
      );
    case "cloud":
      return cloudOutline(b);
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
      return roundedPolygon(
        [
          { x: (b.minX + b.maxX) / 2, y: b.minY },
          { x: b.maxX, y: b.maxY },
          { x: b.minX, y: b.maxY },
        ],
        Math.min(8, smallSide * 0.06),
      );
    case "diamond":
      return roundedPolygon(
        [
          { x: (b.minX + b.maxX) / 2, y: b.minY },
          { x: b.maxX, y: (b.minY + b.maxY) / 2 },
          { x: (b.minX + b.maxX) / 2, y: b.maxY },
          { x: b.minX, y: (b.minY + b.maxY) / 2 },
        ],
        Math.min(4, smallSide * 0.045),
      );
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
  if ((element.filled || element.sketch) && isClosedShape(element.shape)) {
    const polygon = shapeOutline(element.shape, element.from, element.to, element.style.width);
    if (pointInPolygon(a, polygon) || pointInPolygon(b, polygon)) return true;
  }
  return outlineSegments(element).some(([p, q]) =>
    a.x === b.x && a.y === b.y
      ? distanceToSegment(a, p, q) <= reach
      : distanceBetweenSegments(a, b, p, q) <= reach,
  );
}

/** Closed shapes can attract an arrow endpoint from inside or just outside their outline. */
function bindingTarget(scene: Scene, point: Vec2): ShapeElement | undefined {
  const snapDistance = 16;
  let hit: ShapeElement | undefined;
  for (const element of scene) {
    if (element.kind !== "shape" || !isClosedShape(element.shape)) continue;
    if (!bboxContains(element.bbox, point, snapDistance)) continue;
    const polygon = shapeOutline(element.shape, element.from, element.to, element.style.width);
    if (pointInPolygon(point, polygon) || shapeTouches(element, point, point, snapDistance)) {
      hit = element;
    }
  }
  return hit;
}

function center(element: ShapeElement): Vec2 {
  return mix(element.from, element.to, 0.5);
}

/** Find the outline at the midpoint of the side facing the other endpoint. */
function sideAnchor(element: ShapeElement, toward: Vec2, arrowWidth: number): Vec2 {
  const origin = center(element);
  const dx = toward.x - origin.x;
  const dy = toward.y - origin.y;
  const halfWidth = Math.max(1, Math.abs(element.to.x - element.from.x) / 2);
  const halfHeight = Math.max(1, Math.abs(element.to.y - element.from.y) / 2);
  const direction =
    Math.abs(dx) / halfWidth >= Math.abs(dy) / halfHeight
      ? { x: Math.sign(dx || 1), y: 0 }
      : { x: 0, y: Math.sign(dy || 1) };
  const outline = shapeOutline(element.shape, element.from, element.to, element.style.width);
  let nearest = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    const edge = { x: b.x - a.x, y: b.y - a.y };
    const offset = { x: a.x - origin.x, y: a.y - origin.y };
    const determinant = direction.x * edge.y - direction.y * edge.x;
    if (Math.abs(determinant) < 1e-9) continue;
    const t = (offset.x * edge.y - offset.y * edge.x) / determinant;
    const u = (offset.x * direction.y - offset.y * direction.x) / determinant;
    if (t >= 0 && u >= 0 && u <= 1) nearest = Math.min(nearest, t);
  }
  const gap = (element.style.width + arrowWidth) / 2 + 2;
  const length = (Number.isFinite(nearest) ? nearest : 0) + gap;
  return { x: origin.x + direction.x * length, y: origin.y + direction.y * length };
}

/** Recalculate an arrow's endpoints whenever either bound shape moves or is resized. */
export function resolveArrow(arrow: ShapeElement, scene: Scene): ShapeElement {
  if (arrow.shape !== "arrow" || (!arrow.startBinding && !arrow.endBinding)) return arrow;
  function target(id: string | undefined): ShapeElement | undefined {
    const element = id ? scene.get(id) : undefined;
    return element?.kind === "shape" && isClosedShape(element.shape) ? element : undefined;
  }
  const start = target(arrow.startBinding);
  const end = target(arrow.endBinding);
  const from = start
    ? sideAnchor(start, end ? center(end) : arrow.to, arrow.style.width)
    : arrow.from;
  const to = end
    ? sideAnchor(end, start ? center(start) : arrow.from, arrow.style.width)
    : arrow.to;
  if (
    start?.id === arrow.startBinding &&
    end?.id === arrow.endBinding &&
    from.x === arrow.from.x &&
    from.y === arrow.from.y &&
    to.x === arrow.to.x &&
    to.y === arrow.to.y
  ) {
    return arrow;
  }
  return {
    ...arrow,
    startBinding: start?.id,
    endBinding: end?.id,
    from,
    to,
    bbox: shapeBBox("arrow", from, to, arrow.style.width),
  };
}

/** Bind new arrows using the raw pointer locations, including while previewing the drag. */
export function bindArrow(arrow: ShapeElement, scene: Scene, rawTo: Vec2): ShapeElement {
  if (arrow.shape !== "arrow") return arrow;
  const start = bindingTarget(scene, arrow.from);
  const end = bindingTarget(scene, rawTo);
  // A short arrow drawn inside a single shape should remain free rather than collapse.
  if (start && start.id === end?.id) return arrow;
  return resolveArrow({ ...arrow, startBinding: start?.id, endBinding: end?.id }, scene);
}
