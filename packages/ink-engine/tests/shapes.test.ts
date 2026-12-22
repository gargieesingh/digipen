import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  arrowHead,
  constrainShape,
  eraserTouches,
  pointInPolygon,
  shapeBBox,
  shapeOutline,
  shapeTouches,
  type Change,
  type PointerInfo,
  type ShapeElement,
  type ShapeKind,
  type ToolState,
} from "../src";

describe("shape constraints", () => {
  it("squares always have equal sides", () => {
    expect(constrainShape("square", { x: 0, y: 0 }, { x: 40, y: 10 }, false)).toEqual({
      x: 40,
      y: 40,
    });
    expect(constrainShape("square", { x: 0, y: 0 }, { x: -10, y: 30 }, false)).toEqual({
      x: -30,
      y: 30,
    });
  });

  it("Shift makes rectangles, circles and triangles regular", () => {
    for (const shape of ["rectangle", "circle", "triangle"] as ShapeKind[]) {
      expect(constrainShape(shape, { x: 0, y: 0 }, { x: 40, y: 10 }, false)).toEqual({
        x: 40,
        y: 10,
      });
      expect(constrainShape(shape, { x: 0, y: 0 }, { x: 40, y: 10 }, true)).toEqual({
        x: 40,
        y: 40,
      });
    }
  });

  it("Shift snaps lines and arrows to 15 degrees", () => {
    const to = constrainShape("line", { x: 0, y: 0 }, { x: 100, y: 5 }, true);
    expect(to.x).toBeCloseTo(Math.hypot(100, 5));
    expect(to.y).toBeCloseTo(0);
    const diagonal = constrainShape("arrow", { x: 0, y: 0 }, { x: 100, y: 95 }, true);
    expect(diagonal.x).toBeCloseTo(diagonal.y);
    expect(constrainShape("line", { x: 0, y: 0 }, { x: 100, y: 5 }, false)).toEqual({
      x: 100,
      y: 5,
    });
  });
});

describe("shape outlines", () => {
  it("rounds corners gently while preserving the rectangle's side midpoints", () => {
    const rectangle = shapeOutline("rectangle", { x: 100, y: 100 }, { x: 0, y: 0 }, 2);
    expect(rectangle.length).toBeGreaterThan(4);
    expect(pointInPolygon({ x: 50, y: 50 }, rectangle)).toBe(true);
    expect(pointInPolygon({ x: 0.1, y: 0.1 }, rectangle)).toBe(false);
    expect(pointInPolygon({ x: 0.1, y: 50 }, rectangle)).toBe(true);
    expect(rectangle.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100)).toBe(true);
    const triangle = shapeOutline("triangle", { x: 0, y: 0 }, { x: 100, y: 100 }, 2);
    expect(triangle.length).toBeGreaterThan(3);
    expect(pointInPolygon({ x: 50, y: 60 }, triangle)).toBe(true);
    expect(pointInPolygon({ x: 50, y: 0.1 }, triangle)).toBe(false);
    expect(pointInPolygon({ x: 50, y: 95 }, triangle)).toBe(true);
  });

  it("draws a smooth cloud silhouette and keeps ellipse geometry unchanged", () => {
    const cloud = shapeOutline("cloud", { x: 0, y: 0 }, { x: 100, y: 80 }, 2);
    expect(cloud.length).toBeGreaterThan(60);
    expect(pointInPolygon({ x: 50, y: 40 }, cloud)).toBe(true);
    expect(pointInPolygon({ x: 0, y: 0 }, cloud)).toBe(false);
    expect(shapeTouches(shape("cloud", true), { x: 50, y: 50 }, { x: 50, y: 50 }, 1)).toBe(true);
    expect(shapeTouches(shape("cloud", false), { x: 50, y: 50 }, { x: 50, y: 50 }, 1)).toBe(false);
    expect(shapeBBox("cloud", { x: 0, y: 0 }, { x: 100, y: 80 }, 2).minX).toBe(-2);
    const ellipse = shapeOutline("circle", { x: 0, y: 0 }, { x: 20, y: 10 }, 2);
    for (const p of ellipse) {
      expect(((p.x - 10) / 10) ** 2 + ((p.y - 5) / 5) ** 2).toBeCloseTo(1);
    }
  });

  it("ends the arrow shaft at the head", () => {
    const [shaftStart, shaftEnd] = shapeOutline("arrow", { x: 0, y: 0 }, { x: 100, y: 0 }, 4);
    const [tip] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 4);
    expect(shaftStart).toEqual({ x: 0, y: 0 });
    expect(shaftEnd!.x).toBeLessThan(100);
    expect(tip).toEqual({ x: 100, y: 0 });
  });
});

describe("connected arrows", () => {
  function setup(secondShape: ShapeKind = "rectangle") {
    const changes: Change[] = [];
    const editor = new Editor({ onCommit: (change) => changes.push(change) });
    const tool = (patch: Partial<ToolState>) =>
      editor.setToolState({ ...DEFAULT_TOOL_STATE, ...patch });
    tool({ tool: "shape", shape: "rectangle" });
    drag(editor, [0, 0], [100, 100]);
    tool({ tool: "shape", shape: secondShape });
    drag(editor, [300, 0], [420, 100]);
    const [start, end] = editor.scene.ids() as [string, string];
    tool({ tool: "shape", shape: "arrow" });
    editor.pointerDown(sample(94, 35), mouse);
    editor.pointerMove([sample(310, 70)]);
    expect(editor.liveShape).toMatchObject({ startBinding: start, endBinding: end });
    editor.pointerUp();
    const arrowId = editor.scene.ids()[2]!;
    const arrow = () => editor.scene.get(arrowId) as ShapeElement;
    return { editor, changes, tool, start, end, arrow };
  }

  it("snaps both endpoints to facing side midpoints while drawing", () => {
    const { arrow, start, end } = setup();
    expect(arrow()).toMatchObject({
      startBinding: start,
      endBinding: end,
      from: { x: 106, y: 50 },
      to: { x: 294, y: 50 },
    });
  });

  it("follows moved shapes and restores both the shape and arrow on undo/redo", () => {
    const { editor, tool, changes, arrow } = setup();
    tool({ tool: "select" });
    drag(editor, [0, 50], [20, 80]);
    expect(arrow().from).toEqual({ x: 126, y: 80 });
    expect(arrow().to).toEqual({ x: 294, y: 50 });
    const change = changes[changes.length - 1]!;
    expect(change.before).toHaveLength(2);
    editor.undo(change.id);
    expect(arrow().from).toEqual({ x: 106, y: 50 });
    editor.redo(change.id);
    expect(arrow().from).toEqual({ x: 126, y: 80 });
  });

  it("moves an attachment to the new side when its target crosses the other shape", () => {
    const { editor, tool, arrow } = setup();
    tool({ tool: "select" });
    drag(editor, [0, 50], [500, 50]);
    expect(arrow().from).toEqual({ x: 494, y: 50 });
    expect(arrow().to).toEqual({ x: 426, y: 50 });
  });

  it("follows resizing without losing either connection", () => {
    const { editor, tool, start, end, arrow } = setup();
    tool({ tool: "select" });
    editor.pointerDown(sample(420, 50), mouse);
    editor.pointerUp();
    const b = editor.selectionBBox!;
    drag(editor, [b.maxX, b.maxY], [b.maxX + 40, b.maxY + 30]);
    const resized = editor.scene.get(end) as ShapeElement;
    expect(arrow().endBinding).toBe(end);
    expect(arrow().startBinding).toBe(start);
    expect(arrow().to.y).toBeCloseTo((resized.from.y + resized.to.y) / 2);
    expect(arrow().to.x).toBeCloseTo(resized.from.x - 6);
  });

  it("detaches from a deleted shape and restores the attachment on undo", () => {
    const { editor, tool, start, end, arrow } = setup();
    tool({ tool: "select" });
    editor.pointerDown(sample(0, 50), mouse);
    editor.pointerUp();
    const change = editor.deleteSelection()!;
    expect(editor.scene.has(start)).toBe(false);
    expect(arrow().startBinding).toBeUndefined();
    expect(arrow().endBinding).toBe(end);
    editor.undo(change.id);
    expect(editor.scene.has(start)).toBe(true);
    expect(arrow().startBinding).toBe(start);
  });

  it("detaches a target erased with the stroke eraser and restores it on undo", () => {
    const { editor, tool, changes, start, arrow } = setup();
    tool({ tool: "eraser", eraserMode: "stroke" });
    drag(editor, [-10, 50], [0, 50]);
    expect(editor.scene.has(start)).toBe(false);
    expect(arrow().startBinding).toBeUndefined();
    editor.undo(changes[changes.length - 1]!.id);
    expect(editor.scene.has(start)).toBe(true);
    expect(arrow().startBinding).toBe(start);
  });

  it("moves a single bound endpoint while the free end stays put", () => {
    const { editor, tool, start } = setup();
    tool({ tool: "shape", shape: "arrow" });
    drag(editor, [50, 90], [50, 200]);
    const id = editor.scene.ids()[3]!;
    const connector = () => editor.scene.get(id) as ShapeElement;
    expect(connector().startBinding).toBe(start);
    expect(connector().endBinding).toBeUndefined();
    expect(connector().from).toEqual({ x: 50, y: 106 });
    tool({ tool: "select" });
    drag(editor, [0, 50], [10, 60]);
    expect(connector().from).toEqual({ x: 60, y: 116 });
    expect(connector().to).toEqual({ x: 50, y: 200 });
  });

  it("also binds to circles, triangles and clouds using their real outlines", () => {
    for (const kind of ["circle", "triangle", "cloud"] as const) {
      const { editor, end, arrow } = setup(kind);
      expect(arrow().endBinding).toBe(end);
      const target = editor.scene.get(end) as ShapeElement;
      expect(shapeTouches(target, arrow().to, arrow().to, 6)).toBe(true);
      expect(arrow().to.y).toBeCloseTo(50);
    }
  });

  it("leaves arrows and lines free when drawn away from closed shapes", () => {
    const { editor, tool } = setup();
    tool({ tool: "shape", shape: "arrow" });
    drag(editor, [50, 200], [250, 200]);
    const free = [...editor.scene].pop() as ShapeElement;
    expect(free.startBinding).toBeUndefined();
    expect(free.endBinding).toBeUndefined();
    expect(free.to).toEqual({ x: 250, y: 200 });
    tool({ tool: "shape", shape: "line" });
    drag(editor, [90, 30], [310, 70]);
    const line = [...editor.scene].pop() as ShapeElement;
    expect(line.startBinding).toBeUndefined();
    expect(line.to).toEqual({ x: 310, y: 70 });
  });
});

function shape(shape: ShapeKind, filled: boolean): ShapeElement {
  return {
    id: "s",
    kind: "shape",
    shape,
    from: { x: 0, y: 0 },
    to: { x: 100, y: 100 },
    filled,
    style: { color: "#000", width: 4 },
    bbox: { minX: -3, minY: -3, maxX: 103, maxY: 103 },
  };
}

describe("shape hit testing", () => {
  it("outlined shapes are only hit near their outline", () => {
    const s = shape("rectangle", false);
    expect(shapeTouches(s, { x: 50, y: 50 }, { x: 50, y: 50 }, 5)).toBe(false);
    expect(shapeTouches(s, { x: 50, y: 4 }, { x: 50, y: 4 }, 5)).toBe(true);
    expect(eraserTouches(s, { x: 50, y: 50 }, { x: 50, y: 50 }, 5)).toBe(false);
  });

  it("filled shapes are hit anywhere inside", () => {
    expect(shapeTouches(shape("rectangle", true), { x: 50, y: 50 }, { x: 50, y: 50 }, 1)).toBe(
      true,
    );
    expect(shapeTouches(shape("circle", true), { x: 50, y: 50 }, { x: 50, y: 50 }, 1)).toBe(true);
    // The corner of a filled circle's box is outside the circle.
    expect(shapeTouches(shape("circle", true), { x: 5, y: 5 }, { x: 5, y: 5 }, 1)).toBe(false);
  });

  it("sweeps crossing the outline hit it", () => {
    expect(shapeTouches(shape("line", false), { x: 0, y: 100 }, { x: 100, y: 0 }, 1)).toBe(true);
  });
});

const mouse: PointerInfo = { pointerType: "mouse", shift: false };
const sample = (x: number, y: number) => ({ x, y, pressure: 0.5, time: 0 });

function drag(editor: Editor, from: [number, number], to: [number, number], shift = false) {
  editor.pointerDown(sample(...from), { ...mouse, shift });
  editor.setShift(shift);
  editor.pointerMove([sample(...to)]);
  editor.pointerUp();
}

describe("Editor shapes", () => {
  const state = (patch: Partial<ToolState>): ToolState => ({
    ...DEFAULT_TOOL_STATE,
    tool: "shape",
    ...patch,
  });

  it("commits the selected shape with color, width and fill", () => {
    const editor = new Editor();
    editor.setToolState(state({ shape: "circle", color: "#00FF00", filled: true }));
    drag(editor, [10, 10], [60, 30]);
    const [element] = [...editor.scene];
    expect(element).toMatchObject({
      kind: "shape",
      shape: "circle",
      filled: true,
      from: { x: 10, y: 10 },
      to: { x: 60, y: 30 },
      style: { color: "#00FF00", width: DEFAULT_TOOL_STATE.widths.shape },
    });
  });

  it("applies Shift while dragging", () => {
    const editor = new Editor();
    editor.setToolState(state({ shape: "rectangle" }));
    drag(editor, [0, 0], [50, 20], true);
    expect([...editor.scene][0]).toMatchObject({ to: { x: 50, y: 50 } });
  });

  it("shows the shape live while dragging", () => {
    const editor = new Editor();
    editor.setToolState(state({ shape: "arrow" }));
    editor.pointerDown(sample(0, 0), mouse);
    editor.pointerMove([sample(30, 40)]);
    expect(editor.liveShape).toMatchObject({ shape: "arrow", to: { x: 30, y: 40 } });
    editor.pointerUp();
    expect(editor.liveShape).toBeNull();
  });

  it("a click without dragging creates nothing", () => {
    const editor = new Editor();
    editor.setToolState(state({}));
    drag(editor, [5, 5], [6, 6]);
    expect(editor.scene.size).toBe(0);
  });

  it("the eraser removes shapes whole, even in partial mode", () => {
    const editor = new Editor();
    editor.setToolState(state({ shape: "line" }));
    drag(editor, [0, 50], [100, 50]);
    editor.setToolState(state({ tool: "eraser", eraserMode: "partial" }));
    drag(editor, [50, 40], [50, 60]);
    expect(editor.scene.size).toBe(0);
  });
});
