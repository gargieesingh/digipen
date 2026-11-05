import { ChangeTracker, applyChange, revertChange, type Change } from "./changes";
import { cutStroke, eraserTouches } from "./erase";
import { bboxOfPoints, distance } from "./geometry";
import { newId } from "./ids";
import { LaserTrail } from "./laser";
import { Scene } from "./scene";
import { DEFAULT_TOOL_STATE, type EraserMode, type ToolState } from "./toolState";
import { constrainShape, shapeBBox } from "./shapes";
import type { Point, ShapeElement, StrokeElement, Vec2 } from "./types";

export interface PointerSample {
  x: number;
  y: number;
  /** Pointer pressure 0..1 as reported by the browser. */
  pressure: number;
  time: number;
}

export interface PointerInfo {
  pointerType: "pen" | "mouse" | "touch";
  shift: boolean;
  /** The pen's eraser end or eraser (barrel) button is in use: erase partially. */
  eraserButton?: boolean;
}

/** The stroke being drawn right now, for the live layer. */
export interface LiveStroke {
  tool: StrokeElement["tool"];
  points: readonly Point[];
  color: string;
  width: number;
  smoothing: StrokeElement["smoothing"];
}

/** The eraser circle, for the live layer. */
export interface LiveEraser {
  x: number;
  y: number;
  radius: number;
}

export interface EditorEvents {
  /** A finished, undoable edit was applied to the scene. */
  onCommit?(change: Change): void;
  /** The scene changed during a gesture (e.g. while erasing); redraw it. */
  onSceneChange?(): void;
}

/** Pressure used when there is no real pen pressure (mouse, or pressure turned off). */
export const DEFAULT_PRESSURE = 0.5;
/**
 * Changes kept for undo/redo. The global history only reaches back 6 steps, but those can
 * be spread over several monitors, so each editor keeps more than that.
 */
const REMEMBERED_CHANGES = 64;
/** Drags shorter than this (CSS px) are clicks and create no shape. */
const MIN_SHAPE_SIZE = 3;
/** Points closer than this to the previous one (CSS px) add nothing and are dropped. */
const MIN_POINT_DISTANCE = 0.5;

type Gesture =
  | { kind: "stroke"; stroke: LiveStroke & { points: Point[] }; info: PointerInfo }
  | { kind: "shape"; from: Vec2; to: Vec2 }
  | { kind: "laser" }
  | {
      kind: "erase";
      mode: EraserMode;
      radius: number;
      last: Vec2;
      tracker: ChangeTracker;
    };

/**
 * The drawing engine for one monitor: owns the scene and turns pointer input into elements
 * according to the current tool state. It has no DOM or Tauri dependencies.
 */
export class Editor {
  readonly scene = new Scene();
  /** The laser pointer's fading trail (never part of the scene). */
  readonly laser = new LaserTrail();
  private state: ToolState = DEFAULT_TOOL_STATE;
  private gesture: Gesture | null = null;
  private readonly changes = new Map<string, Change>();
  private shift = false;

  constructor(private readonly events: EditorEvents = {}) {}

  get toolState(): ToolState {
    return this.state;
  }

  setToolState(state: ToolState): void {
    this.state = state;
  }

  /** True while a pointer gesture (stroke, drag…) is in progress. */
  get isActive(): boolean {
    return this.gesture !== null;
  }

  get liveStroke(): LiveStroke | null {
    return this.gesture?.kind === "stroke" ? this.gesture.stroke : null;
  }

  /** Whether Shift is held (constrains shapes). */
  setShift(shift: boolean): void {
    this.shift = shift;
  }

  /** The shape being dragged out, as it would be committed now. */
  get liveShape(): ShapeElement | null {
    const g = this.gesture;
    return g?.kind === "shape" ? this.buildShape(g.from, g.to, "live") : null;
  }

  /** The eraser circle while erasing. */
  get liveEraser(): LiveEraser | null {
    const g = this.gesture;
    return g?.kind === "erase" ? { x: g.last.x, y: g.last.y, radius: g.radius } : null;
  }

  pointerDown(sample: PointerSample, info: PointerInfo): void {
    this.cancel();
    if (info.eraserButton || this.state.tool === "eraser") {
      const point = { x: sample.x, y: sample.y };
      this.gesture = {
        kind: "erase",
        mode: info.eraserButton ? "partial" : this.state.eraserMode,
        radius: this.state.widths.eraser / 2,
        last: point,
        tracker: new ChangeTracker(this.scene),
      };
      this.eraseAlong(point, point);
    } else if (this.state.tool === "laser") {
      this.gesture = { kind: "laser" };
      this.laser.start({ x: sample.x, y: sample.y, t: sample.time });
    } else if (this.state.tool === "shape") {
      const point = { x: sample.x, y: sample.y };
      this.shift = info.shift;
      this.gesture = { kind: "shape", from: point, to: point };
    } else if (this.state.tool === "pen" || this.state.tool === "highlighter") {
      const tool = this.state.tool;
      this.gesture = {
        kind: "stroke",
        info,
        stroke: {
          tool,
          points: [this.toPoint(sample, info)],
          color: this.state.color,
          width: this.state.widths[tool],
          smoothing: this.state.smoothing,
        },
      };
    }
  }

  pointerMove(samples: readonly PointerSample[]): void {
    const gesture = this.gesture;
    if (!gesture) return;
    if (gesture.kind === "laser") {
      for (const s of samples) this.laser.add({ x: s.x, y: s.y, t: s.time });
    } else if (gesture.kind === "shape") {
      const last = samples[samples.length - 1];
      if (last) gesture.to = { x: last.x, y: last.y };
    } else if (gesture.kind === "erase") {
      for (const sample of samples) this.eraseAlong(gesture.last, { x: sample.x, y: sample.y });
    } else if (gesture.kind === "stroke") {
      for (const sample of samples) {
        const point = this.toPoint(sample, gesture.info);
        const last = gesture.stroke.points[gesture.stroke.points.length - 1]!;
        if (Math.hypot(point.x - last.x, point.y - last.y) >= MIN_POINT_DISTANCE) {
          gesture.stroke.points.push(point);
        }
      }
    }
  }

  pointerUp(): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (gesture?.kind === "stroke") this.finishStroke(gesture.stroke);
    if (gesture?.kind === "erase") this.record(gesture.tracker);
    if (gesture?.kind === "shape" && distance(gesture.from, gesture.to) >= MIN_SHAPE_SIZE) {
      const shape = this.buildShape(gesture.from, gesture.to, newId());
      this.commit((tracker) => {
        this.scene.add(shape);
        tracker.created(shape.id);
      });
    }
  }

  /** Reverts one of this editor's changes. Returns false if it is unknown. */
  undo(changeId: string): boolean {
    const change = this.changes.get(changeId);
    if (!change) return false;
    this.cancel();
    revertChange(this.scene, change);
    return true;
  }

  /** Re-applies one of this editor's changes. Returns false if it is unknown. */
  redo(changeId: string): boolean {
    const change = this.changes.get(changeId);
    if (!change) return false;
    this.cancel();
    applyChange(this.scene, change);
    return true;
  }

  /** Abandons the current gesture. An erase in progress is kept and recorded. */
  cancel(): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (gesture?.kind === "erase") this.record(gesture.tracker);
  }

  /** Erases everything under the eraser moving from `a` to `b`. */
  private eraseAlong(a: Vec2, b: Vec2): void {
    const gesture = this.gesture;
    if (gesture?.kind !== "erase") return;
    gesture.last = b;
    let changed = false;
    for (const id of this.scene.ids()) {
      const element = this.scene.get(id);
      if (!element) continue;
      if (gesture.mode === "partial" && element.kind === "stroke") {
        const pieces = cutStroke(element, a, b, gesture.radius);
        if (!pieces) continue;
        gesture.tracker.touch(id);
        const index = this.scene.remove(id);
        pieces.forEach((points, i) => {
          const piece: StrokeElement = {
            ...element,
            id: newId(),
            points,
            bbox: bboxOfPoints(points, element.style.width / 2 + 1),
          };
          this.scene.add(piece, index + i);
          gesture.tracker.created(piece.id);
        });
        changed = true;
      } else if (eraserTouches(element, a, b, gesture.radius)) {
        gesture.tracker.touch(id);
        this.scene.remove(id);
        changed = true;
      }
    }
    if (changed) this.events.onSceneChange?.();
  }

  private buildShape(from: Vec2, rawTo: Vec2, id: string): ShapeElement {
    const shape = this.state.shape;
    const width = this.state.widths.shape;
    const to = constrainShape(shape, from, rawTo, this.shift);
    return {
      id,
      kind: "shape",
      shape,
      from,
      to,
      filled: this.state.filled,
      style: { color: this.state.color, width },
      bbox: shapeBBox(shape, from, to, width),
    };
  }

  private toPoint(sample: PointerSample, info: PointerInfo): Point {
    const usePressure = info.pointerType === "pen" && this.state.pressureEnabled;
    const p = usePressure ? Math.min(1, Math.max(0.05, sample.pressure)) : DEFAULT_PRESSURE;
    return { x: sample.x, y: sample.y, p, t: sample.time };
  }

  private finishStroke(stroke: LiveStroke & { points: Point[] }): void {
    const points = stroke.points;
    // A tap without movement still leaves a dot.
    if (points.length === 1) points.push({ ...points[0]!, x: points[0]!.x + 0.1 });
    const element: StrokeElement = {
      id: newId(),
      kind: "stroke",
      tool: stroke.tool,
      points,
      smoothing: stroke.smoothing,
      style: { color: stroke.color, width: stroke.width },
      bbox: bboxOfPoints(points, stroke.width / 2 + 1),
    };
    this.commit((tracker) => {
      this.scene.add(element);
      tracker.created(element.id);
    });
  }

  private remember(change: Change): void {
    this.changes.set(change.id, change);
    if (this.changes.size > REMEMBERED_CHANGES) {
      const oldest = this.changes.keys().next().value;
      if (oldest !== undefined) this.changes.delete(oldest);
    }
  }

  /** Runs an edit, records it as a change and reports it. */
  protected commit(edit: (tracker: ChangeTracker) => void): Change | null {
    const tracker = new ChangeTracker(this.scene);
    edit(tracker);
    return this.record(tracker);
  }

  /** Turns tracked edits into a change and reports it. */
  private record(tracker: ChangeTracker): Change | null {
    const change = tracker.finish(newId());
    if (change) {
      this.remember(change);
      this.events.onCommit?.(change);
    }
    return change;
  }
}
