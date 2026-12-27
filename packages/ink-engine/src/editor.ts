import { ChangeTracker, applyChange, revertChange, type Change } from "./changes";
import { cutStroke, eraserTouches } from "./erase";
import { bboxContains, bboxOfPoints, distance, unionBBox } from "./geometry";
import { newId } from "./ids";
import { LaserTrail } from "./laser";
import { Scene } from "./scene";
import { DEFAULT_TOOL_STATE, type EraserMode, type ToolState } from "./toolState";
import { bindArrow, constrainShape, isClosedShape, resolveArrow, shapeBBox } from "./shapes";
import { approximateMeasure, textBBox, type MeasureLine, type TextEditRequest } from "./text";
import { recolorElement, scaleElement, topmostHit, translateElement } from "./transform";
import type { BBox, Element, Point, ShapeElement, StrokeElement, TextElement, Vec2 } from "./types";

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
  /** The pen's eraser end or eraser (barrel) button is in use. */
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
  /** The selection changed (or moved); redraw its outline. */
  onSelectionChange?(selected: readonly string[]): void;
  /** Text editing started (show a text box) or ended (null: hide it). */
  onTextEdit?(request: TextEditRequest | null): void;
}

export interface EditorOptions {
  /** Monotonic milliseconds for hosts without the browser performance API. */
  now?: () => number;
  /** Measures a line of text; defaults to an approximation. */
  measureLine?: MeasureLine;
}

/** Size of the square corner handles used to resize a selection (CSS px). */
export const HANDLE_SIZE = 10;
/** A selection is never resized below this size (CSS px). */
const MIN_RESIZE = 4;

export type Corner = "nw" | "ne" | "se" | "sw";

/** Corner positions of a box. */
export function cornersOf(b: BBox): Record<Corner, Vec2> {
  return {
    nw: { x: b.minX, y: b.minY },
    ne: { x: b.maxX, y: b.minY },
    se: { x: b.maxX, y: b.maxY },
    sw: { x: b.minX, y: b.maxY },
  };
}

const OPPOSITE: Record<Corner, Corner> = { nw: "se", ne: "sw", se: "nw", sw: "ne" };

/** Pressure used when there is no real pen pressure (mouse, or pressure turned off). */
export const DEFAULT_PRESSURE = 0.5;
/**
 * Changes kept for undo/redo. The global history only reaches back 25 steps, but those can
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
      kind: "move";
      start: Vec2;
      originals: Map<string, Element>;
      tracker: ChangeTracker;
    }
  | {
      kind: "resize";
      anchor: Vec2;
      corner: Vec2;
      originals: Map<string, Element>;
      tracker: ChangeTracker;
    }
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
  // Redo records become unreachable on the next edit, even when the undo stack is short.
  private readonly undone = new Set<string>();
  private shift = false;
  private selected = new Set<string>();
  private textEdit: TextEditRequest | null = null;
  /** Points the browser predicts the pen will reach next; shown live, never committed. */
  private predicted: Point[] = [];
  private readonly now: () => number;
  private readonly measureLine: MeasureLine;

  constructor(
    private readonly events: EditorEvents = {},
    options: EditorOptions = {},
  ) {
    this.now = options.now ?? (() => performance.now());
    this.measureLine = options.measureLine ?? approximateMeasure;
  }

  /** The text being typed or edited, if any. */
  get editingText(): TextEditRequest | null {
    return this.textEdit;
  }

  /** Starts typing new text at `at`, or editing an existing text element. */
  beginTextEdit(at: Vec2, existing?: TextElement): void {
    this.commitText(this.textEdit?.text ?? "");
    this.textEdit = existing
      ? {
          id: existing.id,
          at: existing.at,
          fontSize: existing.fontSize,
          color: existing.style.color,
          text: existing.text,
        }
      : {
          id: null,
          at,
          fontSize: this.state.widths.text,
          color: this.state.color,
          text: "",
        };
    this.events.onTextEdit?.(this.textEdit);
    // Hide the element being edited; the text box shows it instead.
    if (existing) this.events.onSceneChange?.();
  }

  /**
   * Finishes text editing with `text`. New text is added; edited text is replaced, or
   * removed when emptied. Returns the change, if any.
   */
  commitText(text: string): Change | null {
    const edit = this.textEdit;
    if (!edit) return null;
    this.textEdit = null;
    this.events.onTextEdit?.(null);
    const trimmed = text.replace(/\s+$/, "");
    const change = this.commit((tracker) => {
      const existing = edit.id ? this.scene.get(edit.id) : undefined;
      if (existing) {
        tracker.touch(existing.id);
        if (trimmed.trim() === "") this.scene.remove(existing.id);
        else if (existing.kind === "text" && existing.text !== trimmed) {
          this.scene.replace({
            ...existing,
            text: trimmed,
            bbox: textBBox(trimmed, existing.at, existing.fontSize, this.measureLine),
          });
        }
      } else if (trimmed.trim() !== "") {
        const element: TextElement = {
          id: newId(),
          kind: "text",
          text: trimmed,
          at: edit.at,
          fontSize: edit.fontSize,
          style: { color: edit.color, width: edit.fontSize },
          bbox: textBBox(trimmed, edit.at, edit.fontSize, this.measureLine),
        };
        this.scene.add(element);
        tracker.created(element.id);
      }
    });
    // Show the edited element again even when the text did not change.
    if (!change && edit.id) this.events.onSceneChange?.();
    return change;
  }

  /** Double-click: edits the text element under `p`. Returns true if one was found. */
  doubleClick(p: Vec2): boolean {
    const hit = topmostHit(this.scene, p);
    if (hit?.kind !== "text") return false;
    this.cancel();
    this.beginTextEdit(hit.at, hit);
    return true;
  }

  get toolState(): ToolState {
    return this.state;
  }

  setToolState(state: ToolState): void {
    if (state.tool !== "select") this.clearSelection();
    this.state = state;
  }

  /** Updates the text being typed (kept so it can be committed at any time). */
  setEditingText(text: string, draftOrigin?: Vec2): void {
    const edit = this.textEdit;
    if (!edit) return;
    // Reposition only a new draft. Moving an existing label is a separate edit.
    const at = edit.id === null && draftOrigin ? draftOrigin : edit.at;
    this.textEdit = { ...edit, text, at };
  }

  /** True while a pointer gesture (stroke, drag…) is in progress. */
  get isActive(): boolean {
    return this.gesture !== null;
  }

  get liveStroke(): LiveStroke | null {
    const g = this.gesture;
    if (g?.kind !== "stroke") return null;
    if (this.predicted.length === 0) return g.stroke;
    return { ...g.stroke, points: [...g.stroke.points, ...this.predicted] };
  }

  /**
   * Sets predicted samples (from the browser's pointer prediction) that extend the live
   * stroke a little ahead of the pen to hide latency. They are replaced on every move and
   * dropped when the stroke ends.
   */
  setPredicted(samples: readonly PointerSample[]): void {
    const g = this.gesture;
    this.predicted = g?.kind === "stroke" ? samples.map((s) => this.toPoint(s, g.info)) : [];
  }

  /** Ids of the selected elements, bottom to top. */
  get selection(): readonly string[] {
    return this.scene.ids().filter((id) => this.selected.has(id));
  }

  /** Bounding box around all selected elements, or null when nothing is selected. */
  get selectionBBox(): BBox | null {
    let box: BBox | null = null;
    for (const id of this.selection) {
      const element = this.scene.get(id);
      if (element) box = box ? unionBBox(box, element.bbox) : element.bbox;
    }
    return box;
  }

  clearSelection(): void {
    if (this.selected.size === 0) return;
    this.selected.clear();
    this.events.onSelectionChange?.([]);
  }

  /** Removes every element as one undoable change (text being typed is discarded). */
  clearAll(): Change | null {
    this.cancel();
    if (this.textEdit) {
      this.textEdit = null;
      this.events.onTextEdit?.(null);
    }
    this.clearSelection();
    return this.commit((tracker) => {
      for (const id of this.scene.ids()) {
        tracker.touch(id);
        this.scene.remove(id);
      }
    });
  }

  /** Deletes the selected elements as one undoable change. */
  deleteSelection(): Change | null {
    const ids = this.selection;
    if (ids.length === 0) return null;
    this.cancel();
    const change = this.commit((tracker) => {
      for (const id of ids) {
        tracker.touch(id);
        this.scene.remove(id);
      }
      this.refreshArrowBindings(tracker);
    });
    this.selected.clear();
    this.events.onSelectionChange?.([]);
    return change;
  }

  /** Recolors the selected elements as one undoable change. */
  recolorSelection(color: string): Change | null {
    const elements = this.selection
      .map((id) => this.scene.get(id))
      .filter((e): e is Element => !!e && e.style.color.toLowerCase() !== color.toLowerCase());
    if (elements.length === 0) return null;
    return this.commit((tracker) => {
      for (const element of elements) {
        tracker.touch(element.id);
        this.scene.replace(recolorElement(element, color));
      }
    });
  }

  /** The selection corner under `p`, if any. */
  handleAt(p: Vec2): Corner | null {
    const box = this.selectionBBox;
    if (!box) return null;
    const corners = cornersOf(box);
    for (const corner of Object.keys(corners) as Corner[]) {
      const c = corners[corner];
      if (Math.abs(p.x - c.x) <= HANDLE_SIZE && Math.abs(p.y - c.y) <= HANDLE_SIZE) return corner;
    }
    return null;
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
    this.cancel(sample.time);
    // A press anywhere while typing finishes the text first.
    const wasTyping = this.textEdit !== null;
    if (wasTyping) this.commitText(this.textEdit!.text);
    if (info.eraserButton || this.state.tool === "eraser") {
      const point = { x: sample.x, y: sample.y };
      this.gesture = {
        kind: "erase",
        mode: this.state.eraserMode,
        radius: this.state.widths.eraser / 2,
        last: point,
        tracker: new ChangeTracker(this.scene),
      };
      this.eraseAlong(point, point);
    } else if (this.state.tool === "text") {
      // The press that finishes text does not start new text.
      if (wasTyping) return;
      const point = { x: sample.x, y: sample.y };
      const hit = topmostHit(this.scene, point);
      this.beginTextEdit(point, hit?.kind === "text" ? hit : undefined);
    } else if (this.state.tool === "select") {
      this.selectAt({ x: sample.x, y: sample.y }, info.shift);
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
    if (gesture.kind === "move" || gesture.kind === "resize") {
      const last = samples[samples.length - 1];
      if (last) this.dragSelection(gesture, { x: last.x, y: last.y });
    } else if (gesture.kind === "laser") {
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

  pointerUp(now = this.now()): void {
    const gesture = this.gesture;
    this.gesture = null;
    this.predicted = [];
    if (gesture?.kind === "laser") this.laser.end(now);
    if (gesture?.kind === "stroke") this.finishStroke(gesture.stroke);
    if (gesture?.kind === "erase") this.record(gesture.tracker);
    if (gesture?.kind === "move" || gesture?.kind === "resize") {
      this.record(gesture.tracker);
      this.events.onSelectionChange?.(this.selection);
    }
    if (gesture?.kind === "shape" && distance(gesture.from, gesture.to) >= MIN_SHAPE_SIZE) {
      const shape = this.buildShape(gesture.from, gesture.to, newId());
      this.commit((tracker) => {
        this.scene.add(shape);
        tracker.created(shape.id);
      });
    }
  }

  canApplyHistory(id: string, direction: "undo" | "redo"): boolean {
    return this.changes.has(id) && this.undone.has(id) === (direction === "redo");
  }

  /** Reverts one of this editor's changes. Returns false if it is unknown. */
  undo(changeId: string): boolean {
    const change = this.changes.get(changeId);
    if (!change || this.undone.has(changeId)) return false;
    this.cancel();
    this.undone.add(changeId);
    revertChange(this.scene, change);
    this.dropMissingFromSelection();
    return true;
  }

  /** Re-applies one of this editor's changes. Returns false if it is unknown. */
  redo(changeId: string): boolean {
    const change = this.changes.get(changeId);
    if (!change || !this.undone.has(changeId)) return false;
    this.cancel();
    this.undone.delete(changeId);
    applyChange(this.scene, change);
    this.dropMissingFromSelection();
    return true;
  }

  /** Keeps the selection consistent after the scene changed underneath it. */
  private dropMissingFromSelection(): void {
    const before = this.selected.size;
    for (const id of this.selected) if (!this.scene.has(id)) this.selected.delete(id);
    // Moved or resized elements keep their id, so the outline must be redrawn either way.
    if (before > 0) this.events.onSelectionChange?.(this.selection);
  }

  /** Abandons the current gesture. An erase, move or resize in progress is kept and recorded. */
  cancel(now = this.now()): void {
    const gesture = this.gesture;
    this.gesture = null;
    this.predicted = [];
    if (gesture?.kind === "laser") this.laser.end(now);
    if (gesture?.kind === "erase" || gesture?.kind === "move" || gesture?.kind === "resize") {
      this.record(gesture.tracker);
    }
  }

  /**
   * Select-tool press: a corner handle starts a resize; an element (or the selection's box)
   * starts a move; Shift+click adds/removes one element; clicking empty space deselects.
   */
  private selectAt(p: Vec2, shift: boolean): void {
    const corner = this.handleAt(p);
    if (corner && !shift) {
      const corners = cornersOf(this.selectionBBox!);
      this.gesture = {
        kind: "resize",
        anchor: corners[OPPOSITE[corner]],
        corner: corners[corner],
        originals: this.selectedElements(),
        tracker: new ChangeTracker(this.scene),
      };
      return;
    }
    const hit = topmostHit(this.scene, p);
    if (shift) {
      if (hit) {
        if (this.selected.has(hit.id)) this.selected.delete(hit.id);
        else this.selected.add(hit.id);
        this.events.onSelectionChange?.(this.selection);
      }
      return;
    }
    const box = this.selectionBBox;
    const insideSelection = box !== null && bboxContains(box, p);
    if (hit && !this.selected.has(hit.id) && !insideSelection) {
      this.selected = new Set([hit.id]);
      this.events.onSelectionChange?.(this.selection);
    } else if (!hit && !insideSelection) {
      this.clearSelection();
      return;
    }
    this.gesture = {
      kind: "move",
      start: p,
      originals: this.selectedElements(),
      tracker: new ChangeTracker(this.scene),
    };
  }

  private selectedElements(): Map<string, Element> {
    const map = new Map<string, Element>();
    for (const id of this.selection) {
      const element = this.scene.get(id);
      if (element) map.set(id, element);
    }
    return map;
  }

  private dragSelection(gesture: Extract<Gesture, { kind: "move" | "resize" }>, p: Vec2): void {
    let transform: (e: Element) => Element;
    if (gesture.kind === "move") {
      const dx = p.x - gesture.start.x;
      const dy = p.y - gesture.start.y;
      transform = (e) => translateElement(e, dx, dy);
    } else {
      const { anchor, corner } = gesture;
      const scale = (to: number, from: number, origin: number) => {
        const span = from - origin;
        if (Math.abs(span) < 1e-6) return 1;
        const s = (to - origin) / span;
        // Never flip or collapse the selection.
        return Math.max(MIN_RESIZE / Math.abs(span), s);
      };
      let sx = scale(p.x, corner.x, anchor.x);
      let sy = scale(p.y, corner.y, anchor.y);
      if (this.shift) sx = sy = Math.max(sx, sy);
      transform = (e) => scaleElement(e, anchor, sx, sy);
    }
    for (const [id, original] of gesture.originals) {
      if (!this.scene.has(id)) continue;
      // A fully attached connector follows its shapes rather than being dragged off them.
      if (original.kind === "shape" && original.startBinding && original.endBinding) continue;
      gesture.tracker.touch(id);
      this.scene.replace(transform(original));
    }
    this.refreshArrowBindings(gesture.tracker);
    this.events.onSceneChange?.();
    this.events.onSelectionChange?.(this.selection);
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
    if (changed) {
      this.refreshArrowBindings(gesture.tracker);
      this.events.onSceneChange?.();
    }
  }

  /** Dependent connectors participate in the same undoable edit as their target shapes. */
  private refreshArrowBindings(tracker: ChangeTracker): void {
    for (const element of this.scene) {
      if (element.kind !== "shape" || element.shape !== "arrow") continue;
      const updated = resolveArrow(element, this.scene);
      if (updated === element) continue;
      tracker.touch(element.id);
      this.scene.replace(updated);
    }
  }

  private buildShape(from: Vec2, rawTo: Vec2, id: string): ShapeElement {
    const shape = this.state.shape;
    const width = this.state.widths.shape;
    const to = constrainShape(shape, from, rawTo, this.shift);
    const element: ShapeElement = {
      id,
      kind: "shape",
      shape,
      from,
      to,
      filled: isClosedShape(shape) && this.state.filled && !this.state.sketch,
      sketch: isClosedShape(shape) && this.state.sketch,
      style: { color: this.state.color, width },
      bbox: shapeBBox(shape, from, to, width),
    };
    return bindArrow(element, this.scene, rawTo);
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
    for (const id of this.undone) this.changes.delete(id);
    this.undone.clear();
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
      this.dropMissingFromSelection();
      this.events.onCommit?.(change);
    }
    return change;
  }
}
