import type { Vec2 } from "./types";

/** Arc-length sampling keeps pressure and curvature independent of the input point spacing. */
function distances(points: readonly Vec2[], closed: boolean): { along: number[]; total: number } {
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    along.push(along[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const first = points[0];
  const last = points[points.length - 1];
  const closing = closed && first && last ? Math.hypot(first.x - last.x, first.y - last.y) : 0;
  return { along, total: (along[along.length - 1] ?? 0) + closing };
}

function normal(points: readonly Vec2[], i: number, closed: boolean): Vec2 {
  const before = points[closed ? (i + points.length - 1) % points.length : Math.max(0, i - 1)]!;
  const after = points[closed ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)]!;
  const dx = after.x - before.x;
  const dy = after.y - before.y;
  const length = Math.hypot(dx, dy);
  return length ? { x: -dy / length, y: dx / length } : { x: 0, y: 0 };
}

function sampled(points: readonly Vec2[], closed: boolean): Vec2[] {
  if (points.length < 2) return [...points];
  const trace: Vec2[] = [];
  const edges = closed ? points.length : points.length - 1;
  for (let i = 0; i < edges; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      trace.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  if (!closed) trace.push(points[points.length - 1]!);
  return trace;
}

/**
 * Broad, gentle freehand drift, not repeated waves. An open line has a single shallow bow;
 * a closed contour has only two long variations around its entire perimeter.
 */
export function pencilTrace(points: readonly Vec2[], closed: boolean, width: number): Vec2[] {
  const trace = sampled(points, closed);
  const { along, total } = distances(trace, closed);
  if (total === 0) return trace;
  const amplitude = Math.min(2.2, width * 0.15 + 0.65, total / 30);
  return trace.map((p, i) => {
    const t = along[i]! / total;
    const angle = Math.PI * 2 * t;
    const offset =
      amplitude *
      (closed
        ? 0.67 * Math.sin(angle + 0.35) + 0.33 * Math.sin(2 * angle - 1.2)
        : 4 * t * (1 - t) * (0.75 + 0.25 * t));
    const n = normal(trace, i, closed);
    return { x: p.x + n.x * offset, y: p.y + n.y * offset };
  });
}

/** The two edges of a pressure-varying pencil stroke; no opacity seams between segments. */
export function pencilRibbon(
  points: readonly Vec2[],
  closed: boolean,
  width: number,
  accent = false,
): [Vec2[], Vec2[]] {
  const { along, total } = distances(points, closed);
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const t = total ? along[i]! / total : 0;
    const phase = t * Math.PI * 2;
    const pressure = 0.74 + 0.16 * Math.sin(phase + 0.9) + 0.1 * Math.sin(phase * 2 - 0.5);
    const taper = accent ? Math.pow(Math.sin(Math.PI * t), 0.8) : 1;
    const radius = (width / 2) * Math.max(0.04, pressure * taper);
    const n = normal(points, i, closed);
    left.push({ x: p.x + n.x * radius, y: p.y + n.y * radius });
    right.push({ x: p.x - n.x * radius, y: p.y - n.y * radius });
  }
  return [left, right];
}

/** Sparse, tapered corrective strokes, like briefly retracing a pencil line. */
export function pencilRetraces(points: readonly Vec2[], closed: boolean, width: number): Vec2[][] {
  const { along, total } = distances(points, closed);
  if (total < 26) return [];
  const sections = closed
    ? [
        [0.06, 0.23, 1],
        [0.54, 0.69, -1],
      ]
    : [[0.62, 0.95, -1]];
  const distance = Math.min(2.1, width * 0.23 + 0.45);
  const strokes: Vec2[][] = [];
  for (const [start, end, sign] of sections) {
    const segment: Vec2[] = [];
    for (let i = 0; i < points.length; i++) {
      const t = along[i]! / total;
      if (t < start! || t > end!) continue;
      const p = points[i]!;
      const n = normal(points, i, closed);
      const bow = Math.sin(Math.PI * ((t - start!) / (end! - start!)));
      const offset = sign! * distance * bow;
      segment.push({ x: p.x + n.x * offset, y: p.y + n.y * offset });
    }
    if (segment.length >= 2) strokes.push(segment);
  }
  return strokes;
}
