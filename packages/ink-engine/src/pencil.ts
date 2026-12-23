import type { Vec2 } from "./types";

/** A stable, slightly uneven pencil trace around a geometric path. */
export function pencilTrace(
  points: readonly Vec2[],
  closed: boolean,
  width: number,
  pass = 0,
): Vec2[] {
  if (points.length < 2) return [...points];
  const edges = closed ? points.length : points.length - 1;
  const lengths = Array.from({ length: edges }, (_, i) => {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    return Math.hypot(b.x - a.x, b.y - a.y);
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total === 0) return [...points];

  // Length-based waves preserve the same pencil texture when an element is translated.
  // Sample long edges, but retain small curves and corners already in the original path.
  const waves = Math.max(1, Math.round(total / 43));
  const amplitude = Math.min(2.6, width * 0.14 + 0.9, total / 30);
  const trace: Vec2[] = [];
  let traveled = 0;
  for (let i = 0; i < edges; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const length = lengths[i]!;
    if (length === 0) continue;
    const steps = Math.max(1, Math.ceil(length / 5));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const progress = (traveled + length * t) / total;
      const phase = progress * Math.PI * 2;
      const taper = closed ? 1 : Math.min(1, progress * 8, (1 - progress) * 8);
      const offset =
        amplitude *
        taper *
        (0.7 * Math.sin(phase * waves + pass * 1.8) +
          0.3 * Math.sin(phase * (waves * 3 + 1) + pass * 2.6));
      trace.push({
        x: a.x + (b.x - a.x) * t - ((b.y - a.y) / length) * offset,
        y: a.y + (b.y - a.y) * t + ((b.x - a.x) / length) * offset,
      });
    }
    traveled += length;
  }
  if (!closed) trace.push(points[points.length - 1]!);
  return trace;
}
