import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  elementHit,
  scaleElement,
  topmostHit,
  translateElement,
  type Change,
  type Element,
  type PointerInfo,
  type ShapeElement,
  type ToolState,
} from "../src";

const mouse: PointerInfo = { pointerType: "mouse", shift: false };
const shiftMouse: PointerInfo = { pointerType: "mouse", shift: true };
const sample = (x: number, y: number) => ({ x, y, pressure: 0.5, time: 0 });

function setup() {
  const changes: Change[] = [];
  const selections: (readonly string[])[] = [];
  const editor = new Editor({
    onCommit: (c) => changes.push(c),
    onSelectionChange: (s) => selections.push(s),
  });
  const withTool = (patch: Partial<ToolState>) =>
    editor.setToolState({ ...DEFAULT_TOOL_STATE, ...patch });
  // Two rectangles: A at (0,0)-(100,100) and B at (200,0)-(300,100).
  withTool({ tool: "shape", shape: "rectangle" });
  for (const [x1, x2] of [
    [0, 100],
    [200, 300],
  ] as const) {
    editor.pointerDown(sample(x1, 0), mouse);
    editor.pointerMove([sample(x2, 100)]);
    editor.pointerUp();
  }
  withTool({ tool: "select" });
  const [a, b] = editor.scene.ids();
  return { editor, changes, selections, withTool, a: a!, b: b! };
}

const click = (editor: Editor, x: number, y: number, info = mouse) => {
  editor.pointerDown(sample(x, y), info);
  editor.pointerUp();
};

const drag = (editor: Editor, from: [number, number], to: [number, number]) => {
  editor.pointerDown(sample(...from), mouse);
  editor.pointerMove([sample(...to)]);
  editor.pointerUp();
};

const shapeOf = (editor: Editor, id: string) => editor.scene.get(id) as ShapeElement;

describe("hit testing", () => {
  it("finds the topmost element under the pointer", () => {
    const { editor, a } = setup();
    expect(topmostHit(editor.scene, { x: 0, y: 50 })?.id).toBe(a);
    // Inside an outlined rectangle is empty space.
    expect(topmostHit(editor.scene, { x: 50, y: 50 })).toBeNull();
    expect(elementHit(editor.scene.get(a)!, { x: 103, y: 50 })).toBe(true);
  });
});

describe("selection", () => {
  it("click selects, Shift+click adds and removes, empty click deselects", () => {
    const { editor, a, b } = setup();
    click(editor, 0, 50);
    expect(editor.selection).toEqual([a]);
    click(editor, 200, 50, shiftMouse);
    expect(editor.selection).toEqual([a, b]);
    click(editor, 200, 50, shiftMouse);
    expect(editor.selection).toEqual([a]);
    click(editor, 500, 500);
    expect(editor.selection).toEqual([]);
  });

  it("clicking another element replaces the selection", () => {
    const { editor, b } = setup();
    click(editor, 0, 50);
    click(editor, 300, 50);
    expect(editor.selection).toEqual([b]);
  });

  it("dragging moves the selection as one undoable change", () => {
    const { editor, changes, a } = setup();
    drag(editor, [0, 50], [10, 70]);
    expect(shapeOf(editor, a).from).toEqual({ x: 10, y: 20 });
    expect(shapeOf(editor, a).to).toEqual({ x: 110, y: 120 });
    expect(changes).toHaveLength(3);
    editor.undo(changes[2]!.id);
    expect(shapeOf(editor, a).from).toEqual({ x: 0, y: 0 });
    expect(editor.selection).toEqual([a]);
  });

  it("dragging inside the selection's box moves it, even on empty space", () => {
    const { editor, a } = setup();
    click(editor, 0, 50);
    drag(editor, [50, 50], [60, 50]);
    expect(shapeOf(editor, a).from).toEqual({ x: 10, y: 0 });
  });

  it("a click without movement records no change", () => {
    const { editor, changes } = setup();
    click(editor, 0, 50);
    expect(changes).toHaveLength(2);
  });

  it("resizes from a corner handle around the opposite corner", () => {
    const { editor, a } = setup();
    click(editor, 0, 50);
    const box = editor.selectionBBox!;
    expect(editor.handleAt({ x: box.maxX, y: box.maxY })).toBe("se");
    // Drag the bottom-right corner so the box doubles in size.
    const anchorX = box.minX;
    const anchorY = box.minY;
    drag(
      editor,
      [box.maxX, box.maxY],
      [anchorX + (box.maxX - anchorX) * 2, anchorY + (box.maxY - anchorY) * 2],
    );
    const s = shapeOf(editor, a);
    expect(s.from.x).toBeCloseTo(anchorX + (0 - anchorX) * 2);
    expect(s.to.x).toBeCloseTo(anchorX + (100 - anchorX) * 2);
    expect(s.to.y).toBeCloseTo(anchorY + (100 - anchorY) * 2);
  });

  it("never flips or collapses while resizing", () => {
    const { editor, a } = setup();
    click(editor, 0, 50);
    const box = editor.selectionBBox!;
    drag(editor, [box.maxX, box.maxY], [-500, -500]);
    const s = shapeOf(editor, a);
    expect(s.to.x).toBeGreaterThan(s.from.x);
    expect(s.to.y).toBeGreaterThan(s.from.y);
  });

  it("deletes the selection as one undoable change", () => {
    const { editor, changes, a, b } = setup();
    click(editor, 0, 50);
    click(editor, 200, 50, shiftMouse);
    editor.deleteSelection();
    expect(editor.scene.size).toBe(0);
    expect(editor.selection).toEqual([]);
    editor.undo(changes[changes.length - 1]!.id);
    expect(editor.scene.ids()).toEqual([a, b]);
  });

  it("recolors the selection", () => {
    const { editor, a, b } = setup();
    click(editor, 0, 50);
    expect(editor.recolorSelection("#00FF00")).not.toBeNull();
    expect(editor.scene.get(a)!.style.color).toBe("#00FF00");
    expect(editor.scene.get(b)!.style.color).not.toBe("#00FF00");
    // Same color again changes nothing.
    expect(editor.recolorSelection("#00ff00")).toBeNull();
  });

  it("switching to another tool clears the selection", () => {
    const { editor, withTool } = setup();
    click(editor, 0, 50);
    withTool({ tool: "pen" });
    expect(editor.selection).toEqual([]);
  });

  it("drops elements that disappear (undo, erase) from the selection", () => {
    const { editor, changes, b } = setup();
    click(editor, 200, 50);
    expect(editor.selection).toEqual([b]);
    editor.undo(changes[1]!.id); // removes B
    expect(editor.selection).toEqual([]);
  });
});

describe("transforms", () => {
  const stroke: Element = {
    id: "s",
    kind: "stroke",
    tool: "pen",
    smoothing: "off",
    points: [
      { x: 0, y: 0, p: 0.5, t: 0 },
      { x: 10, y: 10, p: 0.7, t: 1 },
    ],
    style: { color: "#000", width: 2 },
    bbox: { minX: -2, minY: -2, maxX: 12, maxY: 12 },
  };

  it("translates and keeps pressure", () => {
    const moved = translateElement(stroke, 5, -5);
    expect(moved.kind === "stroke" && moved.points[1]).toEqual({ x: 15, y: 5, p: 0.7, t: 1 });
    expect(moved.bbox).toEqual({ minX: 3, minY: -7, maxX: 17, maxY: 7 });
  });

  it("scales around an anchor", () => {
    const scaled = scaleElement(stroke, { x: 0, y: 0 }, 2, 3);
    expect(scaled.kind === "stroke" && scaled.points[1]).toMatchObject({ x: 20, y: 30 });
  });
});
