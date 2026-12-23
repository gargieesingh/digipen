import type { Vec2 } from "./types";

/** Parallel diagonal graphite strokes across a bounding box, ready to be clipped. */
export function sketchLines(points: readonly Vec2[], width: number): Vec2[][] {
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
  const span = maxX - minX + height;
  if (height <= 0 || span <= 0) return [];
  const spacing = Math.max(7, width * 2.5, span / 400);
  const lines: Vec2[][] = [];
  for (let offset = -height; offset <= maxX - minX; offset += spacing) {
    lines.push([
      { x: minX + offset, y: maxY },
      { x: minX + offset + height, y: minY },
    ]);
  }
  return lines;
}
