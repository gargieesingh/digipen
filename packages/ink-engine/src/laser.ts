/** How long a laser trail stays visible. */
export const LASER_FADE_MS = 3000;
const LASER_FADE_DURATION_MS = 1200;
/** The laser is always red. */
export const LASER_COLOR = "#FF2D2D";

export interface LaserPoint {
  x: number;
  y: number;
  /** Timestamp in milliseconds (same clock as the render time). */
  t: number;
}

/**
 * The laser pointer's trail. Nothing here is ever committed to the scene; each stroke fades
 * out together within `LASER_FADE_MS` of its latest point.
 */
export class LaserTrail {
  private strokes: LaserPoint[][] = [];

  start(point: LaserPoint): void {
    this.strokes.push([point]);
  }

  add(point: LaserPoint): void {
    const current = this.strokes[this.strokes.length - 1];
    if (current) current.push(point);
    else this.start(point);
  }

  /** Drops complete faded strokes, avoiding abrupt breaks in their paths. */
  prune(now: number): boolean {
    const cutoff = now - LASER_FADE_MS;
    this.strokes = this.strokes.filter((stroke) => stroke[stroke.length - 1]!.t > cutoff);
    return this.strokes.length > 0;
  }

  /** Visible strokes, oldest first. */
  get visible(): readonly (readonly LaserPoint[])[] {
    return this.strokes;
  }

  clear(): void {
    this.strokes = [];
  }
}

/** Opacity of a laser point at time `now`: 1 when new, 0 after `LASER_FADE_MS`. */
export function laserOpacity(point: LaserPoint, now: number): number {
  return Math.max(0, Math.min(1, (LASER_FADE_MS - (now - point.t)) / LASER_FADE_DURATION_MS));
}
