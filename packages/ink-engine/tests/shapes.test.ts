import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  arrowHead,
  constrainShape,
  eraserTouches,
  shapeOutline,
  shapeTouches,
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
  it("builds the expected polygons", () => {
    expect(shapeOutline("rectangle", { x: 10, y: 10 }, { x: 0, y: 0 }, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
    expect(shapeOutline("triangle", { x: 0, y: 0 }, { x: 10, y: 10 }, 2)).toEqual([
      { x: 5, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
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
