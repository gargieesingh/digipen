/** How long a laser trail stays visible. */
export const LASER_FADE_MS = 20000;
/** The laser is always red. */
export const LASER_COLOR = "#FF2D2D";

export interface LaserPoint {
  x: number;
  y: number;
  /** Timestamp in milliseconds (same clock as the render time). */
  t: number;
}

/**
 * The laser pointer's trail. Nothing here is ever committed to the scene; each point simply
 * fades out `LASER_FADE_MS` after it was drawn.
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

  /** Drops points that have fully faded. Returns true while anything is still visible. */
  prune(now: number): boolean {
    const cutoff = now - LASER_FADE_MS;
    this.strokes = this.strokes
      .map((stroke) => {
        const firstVisible = stroke.findIndex((p) => p.t > cutoff);
        // Keep one faded point before the first visible one so the trail does not jump.
        return firstVisible === -1 ? [] : stroke.slice(Math.max(0, firstVisible - 1));
      })
      .filter((stroke) => stroke.length > 0);
    return this.strokes.some((stroke) => stroke.some((p) => p.t > cutoff));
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
  return Math.max(0, Math.min(1, (LASER_FADE_MS - (now - point.t)) / 2000));
}
