import type { Vec2 } from "./types";

export interface SketchMark {
  start: Vec2;
  control: Vec2;
  end: Vec2;
  width: number;
  opacity: number;
}

/** Stable variation by stroke index, so hatching does not flicker or change when moved. */
function variation(index: number, salt: number): number {
  const value = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  const mixed = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296;
}

/**
 * Fine, independent pencil marks. Slight differences in pencil angle, spacing, pressure
 * and curvature create a paper-like hatch instead of a rigid striped pattern.
 * The renderer clips the marks to the shape's actual drawn outline.
 */
export function sketchLines(points: readonly Vec2[], width: number): SketchMark[] {
  if (points.length < 3) return [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const height = maxY - minY;
  const breadth = maxX - minX;
  if (height <= 0 || breadth <= 0) return [];

  const run = height + 8;
  const spacing = Math.max(2.35, Math.min(4, 2.2 + width * 0.15), (breadth + run + 12) / 600);
  const pencilWidth = Math.max(0.55, Math.min(1.15, 0.49 + width * 0.085));
  const overhang = 5 + run * 0.035;
  const marks: SketchMark[] = [];
  for (let offset = -run - overhang; offset <= breadth + overhang; ) {
    const index = marks.length;
    const slope = 0.94 + 0.12 * variation(index, 0);
    const x = minX + offset;
    const top = minY - 4;
    const bottom = maxY + 4;
    const endX = x + run * slope;
    const bow = (variation(index, 1) - 0.5) * 1.25;
    marks.push({
      start: { x, y: bottom },
      control: { x: (x + endX) / 2 + bow, y: (top + bottom) / 2 },
      end: { x: endX, y: top },
      width: pencilWidth * (0.65 + 0.65 * variation(index, 2)),
      opacity: 0.23 + 0.28 * variation(index, 3),
    });
    offset += spacing * (0.68 + 0.64 * variation(index, 4));
  }
  return marks;
}
