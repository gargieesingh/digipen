import { getStroke } from "perfect-freehand";
import type { SmoothingLevel } from "./toolState";
import type { Point, StrokeElement } from "./types";

/** perfect-freehand settings for each smoothing level. */
const SMOOTHING: Record<SmoothingLevel, { smoothing: number; streamline: number }> = {
  off: { smoothing: 0, streamline: 0 },
  low: { smoothing: 0.35, streamline: 0.3 },
  medium: { smoothing: 0.55, streamline: 0.45 },
  high: { smoothing: 0.75, streamline: 0.6 },
};

/** How strongly pen pressure changes the line width (0 = constant width). */
const PEN_THINNING = 0.6;

export type Outline = [number, number][];

/**
 * The filled outline polygon for a stroke. `complete` is false while the stroke is still
 * being drawn, which keeps the end of the line from tapering early.
 */
export function strokeOutline(
  points: readonly Point[],
  options: {
    tool: StrokeElement["tool"];
    width: number;
    smoothing: SmoothingLevel;
    complete: boolean;
  },
): Outline {
  const input = points.map((p) => [p.x, p.y, p.p]);
  const { smoothing, streamline } = SMOOTHING[options.smoothing];
  return getStroke(input, {
    size: options.width,
    thinning: options.tool === "pen" ? PEN_THINNING : 0,
    smoothing,
    streamline,
    simulatePressure: false,
    last: options.complete,
  }) as Outline;
}

export function elementOutline(element: StrokeElement): Outline {
  return strokeOutline(element.points, {
    tool: element.tool,
    width: element.style.width,
    smoothing: element.smoothing,
    complete: true,
  });
}

/**
 * Converts an outline polygon to an SVG path string using quadratic curves through the
 * midpoints, which renders smoothly with few points.
 */
export function outlineToSvgPath(outline: Outline): string {
  const n = outline.length;
  if (n === 0) return "";
  if (n < 3) {
    const [x, y] = outline[0]!;
    return `M${x},${y}Z`;
  }
  const mid = (a: [number, number], b: [number, number]) =>
    `${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}`;
  let d = `M${mid(outline[0]!, outline[1]!)}`;
  for (let i = 1; i < n; i++) {
    const p = outline[i]!;
    const next = outline[(i + 1) % n]!;
    d += ` Q${p[0]},${p[1]} ${mid(p, next)}`;
  }
  return `${d}Z`;
}
