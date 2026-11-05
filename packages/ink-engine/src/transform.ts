import { bboxOfPoints, distanceToPolyline, bboxContains } from "./geometry";
import { shapeBBox, shapeTouches } from "./shapes";
import type { BBox, Element, Vec2 } from "./types";

/** How close (CSS px) a click must be to an element's ink to select it. */
export const HIT_TOLERANCE = 6;

/** True if `p` is on the element's ink (within `tolerance`). */
export function elementHit(element: Element, p: Vec2, tolerance = HIT_TOLERANCE): boolean {
  if (!bboxContains(element.bbox, p, tolerance)) return false;
  switch (element.kind) {
    case "stroke":
      return distanceToPolyline(p, element.points) <= element.style.width / 2 + tolerance;
    case "shape":
      return shapeTouches(element, p, p, tolerance);
    case "text":
      return true;
  }
}

/** The topmost element under `p`, or null. */
export function topmostHit(
  elements: Iterable<Element>,
  p: Vec2,
  tolerance = HIT_TOLERANCE,
): Element | null {
  let hit: Element | null = null;
  for (const element of elements) {
    if (elementHit(element, p, tolerance)) hit = element;
  }
  return hit;
}

function transformBBox(b: BBox, fn: (p: Vec2) => Vec2): BBox {
  return bboxOfPoints([fn({ x: b.minX, y: b.minY }), fn({ x: b.maxX, y: b.maxY })]);
}

/** Applies a point transform to an element; `textScale` scales the text size. */
function transformElement(element: Element, fn: (p: Vec2) => Vec2, textScale: number): Element {
  switch (element.kind) {
    case "stroke": {
      const points = element.points.map((p) => ({ ...p, ...fn(p) }));
      return { ...element, points, bbox: bboxOfPoints(points, element.style.width / 2 + 1) };
    }
    case "shape": {
      const from = fn(element.from);
      const to = fn(element.to);
      return {
        ...element,
        from,
        to,
        bbox: shapeBBox(element.shape, from, to, element.style.width),
      };
    }
    case "text":
      return {
        ...element,
        at: fn(element.at),
        fontSize: Math.max(4, element.fontSize * textScale),
        bbox: transformBBox(element.bbox, fn),
      };
  }
}

export function translateElement(element: Element, dx: number, dy: number): Element {
  return transformElement(element, (p) => ({ x: p.x + dx, y: p.y + dy }), 1);
}

/** Scales an element around `anchor`. Text size follows the vertical scale. */
export function scaleElement(element: Element, anchor: Vec2, sx: number, sy: number): Element {
  return transformElement(
    element,
    (p) => ({ x: anchor.x + (p.x - anchor.x) * sx, y: anchor.y + (p.y - anchor.y) * sy }),
    sy,
  );
}

export function recolorElement(element: Element, color: string): Element {
  return { ...element, style: { ...element.style, color } };
}
