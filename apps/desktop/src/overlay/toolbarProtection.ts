export type PixelRect = readonly [number, number, number, number];

interface Position {
  x: number;
  y: number;
}

/** Whether a point or line segment intersects a protected physical-pixel rectangle. */
export function crossesToolbar(
  from: Position,
  to: Position,
  rects: readonly PixelRect[],
  scale: number,
): boolean {
  const x = from.x * scale;
  const y = from.y * scale;
  const dx = (to.x - from.x) * scale;
  const dy = (to.y - from.y) * scale;
  return rects.some(([left, top, right, bottom]) => {
    let enter = 0;
    let exit = 1;
    // Intersect the segment's parametric interval with each axis of the rectangle.
    for (const [origin, delta, low, high] of [
      [x, dx, left, right],
      [y, dy, top, bottom],
    ] as const) {
      if (delta === 0) {
        if (origin < low || origin > high) return false;
      } else {
        const a = (low - origin) / delta;
        const b = (high - origin) / delta;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
        if (enter > exit) return false;
      }
    }
    return true;
  });
}
