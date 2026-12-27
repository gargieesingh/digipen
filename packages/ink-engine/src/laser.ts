/** How long a released laser trail stays visible. */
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

/** All visible laser strokes stay opaque during contact and fade together after release. */
export class LaserTrail {
  private strokes: LaserPoint[][] = [];
  private releasedAt: number | null = null;

  start(point: LaserPoint): void {
    this.prune(point.t);
    this.releasedAt = null;
    this.strokes.push([point]);
  }

  add(point: LaserPoint): void {
    const current = this.strokes[this.strokes.length - 1];
    if (current && this.releasedAt === null) current.push(point);
    else this.start(point);
  }

  /** Start the shared fade timer only when contact ends, even after a long pause. */
  end(now: number): void {
    if (this.strokes.length > 0 && this.releasedAt === null) this.releasedAt = now;
  }

  opacity(now: number): number {
    if (this.strokes.length === 0) return 0;
    if (this.releasedAt === null) return 1;
    return fadeOpacity(this.releasedAt, now);
  }

  /** A held trail changes only on input. Sleep through the opaque part after lift. */
  nextFrameDelay(now: number): number | null {
    if (this.releasedAt === null || !this.strokes.length) return null;
    return Math.max(0, this.releasedAt + LASER_FADE_MS - LASER_FADE_DURATION_MS - now);
  }

  /** Drop all the strokes at the same time, never while contact is active. */
  prune(now: number): boolean {
    if (this.opacity(now) === 0) this.clear();
    return this.strokes.length > 0;
  }

  /** Visible strokes, oldest first. */
  get visible(): readonly (readonly LaserPoint[])[] {
    return this.strokes;
  }

  clear(): void {
    this.strokes = [];
    this.releasedAt = null;
  }
}

function fadeOpacity(releasedAt: number, now: number): number {
  return Math.max(0, Math.min(1, (LASER_FADE_MS - (now - releasedAt)) / LASER_FADE_DURATION_MS));
}

/** Opacity after the given timestamp: 1 at release, 0 after LASER_FADE_MS. */
export function laserOpacity(point: LaserPoint, now: number): number {
  return fadeOpacity(point.t, now);
}
