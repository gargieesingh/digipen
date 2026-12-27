import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import {
  Editor,
  textFont,
  type Change,
  type TextEditRequest,
  clearCanvas,
  drawEraserCircle,
  LaserLayer,
  drawLaserDot,
  drawLiveShape,
  drawLiveStroke,
  drawScene,
  drawSelection,
  type PointerInfo,
  type PointerSample,
  type ToolState,
} from "@digipen/ink-engine";
import { availableMonitors, getCurrentWindow } from "@tauri-apps/api/window";
import { StrokeRelay, localSamples, type Segment } from "./strokeRelay";
import { crossesToolbar, type PixelRect } from "./toolbarProtection";

function toSample(e: PointerEvent): PointerSample {
  return { x: e.clientX, y: e.clientY, pressure: e.pressure, time: e.timeStamp };
}

/** Pointer-event button bits for a pen's barrel button and eraser end. */
const PEN_BARREL_BUTTONS = 2;
const PEN_ERASER_BUTTONS = 32;
const PEN_BARREL_BUTTON = 2;
const PEN_ERASER_BUTTON = 5;

/** True when the pen's eraser end or barrel button is in use. */
function penEraserActive(e: PointerEvent): boolean {
  return (
    e.pointerType === "pen" &&
    ((e.buttons & (PEN_BARREL_BUTTONS | PEN_ERASER_BUTTONS)) !== 0 ||
      e.button === PEN_BARREL_BUTTON ||
      e.button === PEN_ERASER_BUTTON)
  );
}

function toInfo(e: PointerEvent): PointerInfo {
  const pointerType =
    e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
  return { pointerType, shift: e.shiftKey, eraserButton: penEraserActive(e) };
}

/** Sizes a canvas to the window in device pixels and sets it up to draw in CSS pixels. */
function fitCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(window.innerWidth * dpr);
  const height = Math.round(window.innerHeight * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/**
 * Connects one overlay's canvases to its editor: routes pointer input in, and renders the
 * committed layer (all finished ink) and the live layer (only what is being drawn now).
 * Kept outside React so drawing never waits for a re-render.
 */
export interface InkControllerEvents {
  /** A stroke started (true) or ended (false); mode changes wait for it to end. */
  onStrokeActive?(active: boolean): void;
  /** A new undoable change was made on this overlay (`group` joins a multi-monitor step). */
  onCommit?(change: Change, group?: string): void;
  /** Drawing started while the ink is hidden: show it again. */
  onRevealInk?(): void;
  /** This overlay's selection became empty (false) or non-empty (true). */
  onSelectionActive?(active: boolean): void;
  /** Text editing started (show the text box) or ended (null). */
  onTextEdit?(request: TextEditRequest | null): void;
}

/** Measures text with the same font the renderer uses. */
function canvasMeasure(): (line: string, fontSize: number) => number {
  const ctx = document.createElement("canvas").getContext("2d");
  return (line, fontSize) => {
    if (!ctx) return line.length * fontSize * 0.55;
    ctx.font = textFont(fontSize);
    return ctx.measureText(line).width;
  };
}

export class InkController {
  readonly editor: Editor;
  private committed: HTMLCanvasElement | null = null;
  private live: HTMLCanvasElement | null = null;
  private frame: number | null = null;
  private readonly laserLayer = new LaserLayer();
  private relay?: StrokeRelay;
  private receiving?: string;
  private layoutVersion = 0;
  private drawing = false;
  private historyBusy = false;
  private lastOperation = 0;
  private deferred: (() => void)[] = [];
  private lastPointerType: string | null = null;
  private protectedRects: PixelRect[] = [];
  private capture: { target: Element; id: number } | null = null;
  private lastPoint: PointerSample | null = null;

  private strokeActive = false;
  private selectionActive = false;
  private color: string | null = null;
  /** History group for the change being made right now (Clear all). */
  private group: string | undefined;
  private committedFrame: number | null = null;
  /** What follows the pointer while hovering (not pressing): eraser circle or laser dot. */
  private hover: { x: number; y: number; kind: "eraser" | "laser" } | null = null;
  /** Shift as reported by the core's keyboard hook (pen events may not carry it). */
  private externalShift = false;

  constructor(private readonly events: InkControllerEvents = {}) {
    this.editor = new Editor(
      {
        onCommit: (change) => {
          this.redrawCommitted();
          this.events.onCommit?.(change, this.group);
        },
        onSceneChange: () => this.scheduleCommitted(),
        onSelectionChange: (selected) => {
          this.scheduleLive();
          const active = selected.length > 0;
          if (active !== this.selectionActive) {
            this.selectionActive = active;
            this.events.onSelectionActive?.(active);
          }
        },
        onTextEdit: (request) => {
          this.events.onTextEdit?.(request);
          // Typing counts as an ongoing gesture, so mode changes wait for it to finish.
          this.syncStrokeActive();
        },
      },
      { measureLine: canvasMeasure() },
    );
  }

  attach(committed: HTMLCanvasElement, live: HTMLCanvasElement): () => void {
    this.committed = committed;
    this.live = live;
    const onResize = () => {
      this.redrawCommitted();
      this.scheduleLive();
    };
    onResize();
    window.addEventListener("resize", onResize);
    const stopRelay = listen<Segment>("ink-segment", ({ payload }) => this.receive(payload));
    const unlisten = listen<PixelRect[]>("toolbar-protection", (event) => {
      this.protectedRects = event.payload;
      if (this.lastPoint && this.blocked(this.lastPoint, this.lastPoint)) this.pointerUp();
      this.hover = null;
      this.scheduleLive();
    });
    return () => {
      void stopRelay.then((stop) => stop());
      this.layoutVersion++;
      void this.relay?.finish();
      void unlisten.then((stop) => stop());
      this.releaseCapture();
      window.removeEventListener("resize", onResize);
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      if (this.committedFrame !== null) cancelAnimationFrame(this.committedFrame);
      this.frame = null;
      this.committedFrame = null;
      this.laserLayer.dispose();
      this.committed = null;
      this.live = null;
    };
  }

  setToolState(state: ToolState): void {
    if (this.historyBusy) {
      this.deferred.push(() => this.setToolState(state));
      return;
    }
    // Both the toolbar and the pen's eraser button always remove whole strokes.
    if (state.tool !== this.editor.toolState.tool) this.hover = null;
    this.editor.setToolState({ ...state, eraserMode: "stroke" });
    // Picking a color while something is selected recolors the selection.
    if (this.color !== null && state.color !== this.color) {
      this.editor.recolorSelection(state.color);
    }
    this.color = state.color;
    this.scheduleLive();
  }

  /** Clears this overlay's ink as part of a multi-monitor "Clear all" step. */
  clearAll(group: string): void {
    if (this.historyBusy) {
      this.deferred.push(() => this.clearAll(group));
      return;
    }
    // A partially erased or dragged item is its own edit, not another clear participant.
    this.pointerUp();
    this.group = group;
    try {
      this.editor.laser.clear();
      this.editor.clearAll();
      this.releaseCapture();
    } finally {
      this.group = undefined;
    }
    this.syncStrokeActive();
    this.scheduleLive();
  }

  /** Double-click: edits the text under the pointer. */
  doubleClick(e: MouseEvent): void {
    if (this.historyBusy) return;
    const point = { x: e.clientX, y: e.clientY };
    if (this.drawing && !this.blocked(point, point) && this.editor.doubleClick(point)) {
      this.scheduleLive();
    }
  }

  /** The text box changed. */
  setEditingText(text: string): void {
    this.editor.setEditingText(text);
  }

  /** The text box was finished (Esc / Ctrl+Enter). */
  commitText(): void {
    const text = this.editor.editingText;
    if (text) this.editor.commitText(text.text);
  }

  /** Deletes this overlay's selection (Delete key or the toolbar's delete button). */
  deleteSelection(): void {
    if (this.historyBusy) {
      this.deferred.push(() => this.deleteSelection());
      return;
    }
    this.editor.deleteSelection();
  }

  /** Enables or disables input. Leaving draw mode mid-stroke keeps what was drawn so far. */
  setDrawing(drawing: boolean): void {
    this.drawing = drawing;
    const version = ++this.layoutVersion;
    if (drawing) {
      const index = Number(getCurrentWindow().label.slice("overlay-".length));
      void availableMonitors()
        .then((screens) => {
          if (this.layoutVersion === version)
            this.relay = new StrokeRelay(
              (target, segment) => emitTo(target, "ink-segment", segment),
              screens,
              index,
            );
        })
        .catch((error) => console.error("Could not query display layout", error));
    }
    if (!drawing) {
      this.pointerUp();
      this.relay = undefined;
    }
    if (!drawing) {
      this.lastPointerType = null;
      this.hover = null;
      this.scheduleLive();
      this.editor.clearSelection();
      const text = this.editor.editingText;
      if (text) this.editor.commitText(text.text);
    }
    this.syncStrokeActive();
  }

  pointerDown(e: PointerEvent, target: Element): void {
    if (!this.drawing || this.historyBusy) return;
    if (this.receiving) this.pointerUp();
    this.notePointerType(e);
    const point = toSample(e);
    if (this.blocked(point, point)) {
      if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
      return;
    }
    // Mouse: only the primary button draws. Pen: the barrel/eraser buttons erase.
    if (e.pointerType !== "pen" && e.button !== 0) return;
    this.hover = null;
    this.releaseCapture();
    target.setPointerCapture(e.pointerId);
    this.capture = { target, id: e.pointerId };
    this.lastPoint = point;
    const state = this.editor.toolState;
    // Drawing on hidden ink would be invisible, so the ink comes back first.
    if (!state.inkVisible && state.tool !== "laser" && state.tool !== "select") {
      this.events.onRevealInk?.();
    }
    const info = toInfo(e);
    info.shift ||= this.externalShift;
    this.editor.setShift(info.shift);
    this.relay?.begin(state.tool, info);
    this.editor.pointerDown(point, info);
    this.syncStrokeActive();
    this.scheduleLive();
  }

  // Only the capture owner reports stroke activity to the global mode worker.
  private receive(segment: Segment) {
    if (!this.drawing || this.historyBusy || this.capture || this.editor.editingText) return;
    const points = localSamples(segment, window.devicePixelRatio || 1);
    if (segment.start) {
      if (this.receiving) this.pointerUp();
      if (this.editor.toolState.tool !== segment.tool || !points[0]) return;
      this.receiving = this.group = segment.group;
      this.hover = null;
      this.editor.pointerDown(points.shift()!, segment.info);
    }
    if (this.receiving !== segment.group) return;
    if (points.length) this.editor.pointerMove(points);
    if (segment.end) this.pointerUp();
    else this.scheduleLive();
  }

  pointerMove(e: PointerEvent): void {
    if (this.receiving) return;
    this.notePointerType(e);
    const point = toSample(e);
    if (!this.editor.isActive) {
      if (this.blocked(point, point)) {
        this.pointerLeave();
      } else {
        this.updateHover(e);
      }
      return;
    }
    if (this.capture && e.pointerId !== this.capture.id) return;
    this.editor.setShift(e.shiftKey || this.externalShift);
    const coalesced = e.getCoalescedEvents?.() ?? [];
    const samples = (coalesced.length > 0 ? coalesced : [e]).map(toSample);
    const safe = this.safeSamples(samples, this.lastPoint ?? point);
    if (safe.length > 0) {
      this.group = this.relay?.move(this.lastPoint ?? point, safe, window.devicePixelRatio || 1);
      this.editor.pointerMove(safe);
      this.lastPoint = safe[safe.length - 1]!;
    }
    if (safe.length !== samples.length) {
      // A contact that drags into a protected toolbar must stop drawing there.
      // Release capture immediately; the next contact can interact with the toolbar.
      this.pointerUp();
      return;
    }
    const predicted = (e.getPredictedEvents?.() ?? []).slice(0, 2).map(toSample);
    this.editor.setPredicted(this.safeSamples(predicted, this.lastPoint ?? point));
    this.scheduleLive();
  }

  pointerUp(pointerId?: number): void {
    if (pointerId !== undefined && this.capture?.id !== pointerId) return;
    if (!this.receiving) void this.relay?.finish();
    if (this.editor.isActive) this.editor.pointerUp();
    this.group = this.receiving = undefined;
    this.releaseCapture();
    this.syncStrokeActive();
    this.scheduleLive();
  }

  private releaseCapture(): void {
    const capture = this.capture;
    this.capture = null;
    this.lastPoint = null;
    if (capture?.target.hasPointerCapture(capture.id)) {
      capture.target.releasePointerCapture(capture.id);
    }
  }

  private blocked(from: { x: number; y: number }, to: { x: number; y: number }): boolean {
    return crossesToolbar(from, to, this.protectedRects, window.devicePixelRatio || 1);
  }

  private safeSamples(samples: PointerSample[], start: PointerSample): PointerSample[] {
    let previous = start;
    const safe: PointerSample[] = [];
    for (const sample of samples) {
      if (this.blocked(previous, sample)) break;
      safe.push(sample);
      previous = sample;
    }
    return safe;
  }

  /** Native pen events also confirm the active device when drawing began via a hotkey. */
  private notePointerType(e: PointerEvent): void {
    if (!this.drawing || e.pointerType === this.lastPointerType) return;
    this.lastPointerType = e.pointerType;
    if (e.pointerType === "pen") void invoke("report_pen_seen");
  }

  /** Shift state from the core; updates a shape being dragged right away. */
  setExternalShift(shift: boolean): void {
    this.externalShift = shift;
    if (this.editor.isActive) {
      this.editor.setShift(shift);
      this.scheduleLive();
    }
  }

  pointerLeave(): void {
    if (this.hover) {
      this.hover = null;
      this.scheduleLive();
    }
  }

  /** Shows the eraser circle or laser dot under a hovering pointer. */
  private updateHover(e: PointerEvent): void {
    const tool = this.editor.toolState.tool;
    const kind = !this.drawing
      ? null
      : tool === "eraser" || penEraserActive(e)
        ? "eraser"
        : tool === "laser"
          ? "laser"
          : null;
    if (!kind && !this.hover) return;
    this.hover = kind ? { x: e.clientX, y: e.clientY, kind } : null;
    this.scheduleLive();
  }

  /** Reports stroke start/end once per change. */
  private syncStrokeActive(): void {
    const active = this.editor.isActive || this.editor.editingText !== null;
    if (active !== this.strokeActive) {
      this.strokeActive = active;
      this.events.onStrokeActive?.(active);
    }
  }

  /** Reserve this scene while the other monitors check their part of the same edit. */
  async applyHistory(operation: number, changeId: string, direction: "undo" | "redo") {
    if (operation <= this.lastOperation) return;
    this.lastOperation = operation;
    const ready =
      !this.historyBusy &&
      !this.editor.isActive &&
      !this.editor.editingText &&
      this.editor.canApplyHistory(changeId, direction);
    if (ready) this.historyBusy = true;
    try {
      const accepted = await invoke<boolean>("history_ready", { operation, changeId, ready });
      if (!ready || !accepted) return;
      if (direction === "undo") this.editor.undo(changeId);
      else this.editor.redo(changeId);
      this.syncStrokeActive();
      this.redrawCommitted();
      this.scheduleLive();
    } catch (error) {
      console.error("Could not confirm history operation", error);
    } finally {
      if (ready) {
        this.historyBusy = false;
        for (const apply of this.deferred.splice(0)) apply();
      }
    }
  }

  redrawCommitted(): void {
    const ctx = this.committed && fitCanvas(this.committed);
    if (!ctx) return;
    clearCanvas(ctx);
    // Text being edited is shown by the text box instead.
    const editing = this.editor.editingText?.id;
    drawScene(ctx, this.editor.scene, editing ? new Set([editing]) : undefined);
  }

  private scheduleCommitted(): void {
    if (this.committedFrame === null) {
      this.committedFrame = requestAnimationFrame(() => {
        this.committedFrame = null;
        this.redrawCommitted();
      });
    }
  }

  private scheduleLive(): void {
    if (this.frame === null) this.frame = requestAnimationFrame(() => this.renderLive());
  }

  private renderLive(): void {
    this.frame = null;
    const ctx = this.live && fitCanvas(this.live);
    if (!ctx) return;
    clearCanvas(ctx);
    const stroke = this.editor.liveStroke;
    if (stroke) drawLiveStroke(ctx, stroke);
    const shape = this.editor.liveShape;
    if (shape) drawLiveShape(ctx, shape);
    const selection = this.editor.selectionBBox;
    if (selection) drawSelection(ctx, selection);
    const eraser = this.editor.liveEraser;
    if (eraser) {
      drawEraserCircle(ctx, eraser.x, eraser.y, eraser.radius);
    } else if (this.hover?.kind === "eraser") {
      drawEraserCircle(ctx, this.hover.x, this.hover.y, this.editor.toolState.widths.eraser / 2);
    } else if (this.hover?.kind === "laser") {
      drawLaserDot(ctx, this.hover.x, this.hover.y);
    }
    this.laserLayer.paint(ctx, this.editor.laser, performance.now(), () => this.scheduleLive());
  }
}
