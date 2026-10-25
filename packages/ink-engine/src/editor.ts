import { ChangeTracker, applyChange, revertChange, type Change } from "./changes";
import { bboxOfPoints } from "./geometry";
import { newId } from "./ids";
import { Scene } from "./scene";
import { DEFAULT_TOOL_STATE, type ToolState } from "./toolState";
import type { Point, StrokeElement } from "./types";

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
}

/** The stroke being drawn right now, for the live layer. */
export interface LiveStroke {
  tool: StrokeElement["tool"];
  points: readonly Point[];
  color: string;
  width: number;
  smoothing: StrokeElement["smoothing"];
}

export interface EditorEvents {
  /** A finished, undoable edit was applied to the scene. */
  onCommit?(change: Change): void;
}

/** Pressure used when there is no real pen pressure (mouse, or pressure turned off). */
export const DEFAULT_PRESSURE = 0.5;
/**
 * Changes kept for undo/redo. The global history only reaches back 6 steps, but those can
 * be spread over several monitors, so each editor keeps more than that.
 */
const REMEMBERED_CHANGES = 64;
/** Points closer than this to the previous one (CSS px) add nothing and are dropped. */
const MIN_POINT_DISTANCE = 0.5;

type Gesture = { kind: "stroke"; stroke: LiveStroke & { points: Point[] }; info: PointerInfo };

/**
 * The drawing engine for one monitor: owns the scene and turns pointer input into elements
 * according to the current tool state. It has no DOM or Tauri dependencies.
 */
export class Editor {
  readonly scene = new Scene();
  private state: ToolState = DEFAULT_TOOL_STATE;
  private gesture: Gesture | null = null;
  private readonly changes = new Map<string, Change>();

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

  pointerDown(sample: PointerSample, info: PointerInfo): void {
    this.cancel();
    if (this.state.tool === "pen") {
      this.gesture = {
        kind: "stroke",
        info,
        stroke: {
          tool: "pen",
          points: [this.toPoint(sample, info)],
          color: this.state.color,
          width: this.state.widths.pen,
          smoothing: this.state.smoothing,
        },
      };
    }
  }

  pointerMove(samples: readonly PointerSample[]): void {
    const gesture = this.gesture;
    if (!gesture) return;
    if (gesture.kind === "stroke") {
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

  /** Abandons the current gesture without changing the scene. */
  cancel(): void {
    this.gesture = null;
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
    const change = tracker.finish(newId());
    if (change) {
      this.remember(change);
      this.events.onCommit?.(change);
    }
    return change;
  }
}
