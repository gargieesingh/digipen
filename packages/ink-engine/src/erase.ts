import { bboxIntersects, distance, distanceBetweenSegments, distanceToSegment } from "./geometry";
import { shapeTouches } from "./shapes";
import type { BBox, Element, Point, StrokeElement, Vec2 } from "./types";

/** Bounding box of the eraser moving from `a` to `b` with the given radius. */
export function eraserBBox(a: Vec2, b: Vec2, radius: number): BBox {
  return {
    minX: Math.min(a.x, b.x) - radius,
    minY: Math.min(a.y, b.y) - radius,
    maxX: Math.max(a.x, b.x) + radius,
    maxY: Math.max(a.y, b.y) + radius,
  };
}

/** True if the eraser moving from `a` to `b` touches the element's ink. */
export function eraserTouches(element: Element, a: Vec2, b: Vec2, radius: number): boolean {
  if (!bboxIntersects(element.bbox, eraserBBox(a, b, radius))) return false;
  if (element.kind === "stroke") {
    const reach = radius + element.style.width / 2;
    const points = element.points;
    if (points.length === 1) return distanceToSegment(points[0]!, a, b) <= reach;
    for (let i = 1; i < points.length; i++) {
      if (distanceBetweenSegments(points[i - 1]!, points[i]!, a, b) <= reach) return true;
    }
    return false;
  }
  if (element.kind === "shape") return shapeTouches(element, a, b, radius);
  // Text is erased whole when the eraser reaches its bounds.
  return true;
}

/**
 * Inserts extra points so no two neighbours are further apart than `spacing`, letting the
 * eraser cut long straight segments in the middle.
 */
export function densify(points: readonly Point[], spacing: number): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    if (i > 0) {
      const prev = points[i - 1]!;
      const steps = Math.floor(distance(prev, p) / spacing);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        result.push({
          x: prev.x + (p.x - prev.x) * t,
          y: prev.y + (p.y - prev.y) * t,
          p: prev.p + (p.p - prev.p) * t,
          t: prev.t + (p.t - prev.t) * t,
        });
      }
    }
    result.push(p);
  }
  return result;
}

/**
 * Cuts the part of a stroke under the eraser (moving from `a` to `b`).
 * Returns the remaining pieces (possibly none), or null when the stroke is untouched.
 */
export function cutStroke(
  stroke: StrokeElement,
  a: Vec2,
  b: Vec2,
  radius: number,
): Point[][] | null {
  if (!eraserTouches(stroke, a, b, radius)) return null;
  // Points whose ink would still overlap the eraser circle are removed too, so the cut
  // ends (round caps of half the width) stay outside the circle.
  const reach = radius + stroke.style.width / 2;
  const points = densify(stroke.points, Math.max(1, radius / 2));
  const pieces: Point[][] = [];
  let current: Point[] = [];
  let removed = false;
  for (const point of points) {
    if (distanceToSegment(point, a, b) <= reach) {
      removed = true;
      if (current.length > 1) pieces.push(current);
      current = [];
    } else {
      current.push(point);
    }
  }
  if (current.length > 1) pieces.push(current);
  return removed ? pieces : null;
}
