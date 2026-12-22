import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  cutStroke,
  densify,
  eraserTouches,
  type Change,
  type PointerInfo,
  type StrokeElement,
  type ToolState,
} from "../src";

function horizontal(id = "s", width = 4): StrokeElement {
  const points = [0, 100].map((x) => ({ x, y: 0, p: 0.5, t: x }));
  return {
    id,
    kind: "stroke",
    tool: "pen",
    smoothing: "off",
    points,
    style: { color: "#000", width },
    bbox: { minX: -3, minY: -3, maxX: 103, maxY: 3 },
  };
}

describe("eraser geometry", () => {
  it("densifies long segments", () => {
    const points = densify(horizontal().points, 10);
    expect(points.length).toBeGreaterThanOrEqual(10);
    for (let i = 1; i < points.length; i++) {
      expect(points[i]!.x - points[i - 1]!.x).toBeLessThanOrEqual(10);
    }
  });

  it("detects whether the eraser reaches the ink", () => {
    const s = horizontal();
    expect(eraserTouches(s, { x: 50, y: 10 }, { x: 50, y: 10 }, 9)).toBe(true); // 9 + 2 >= 10
    expect(eraserTouches(s, { x: 50, y: 20 }, { x: 50, y: 20 }, 9)).toBe(false);
    // A fast eraser sweep crossing the line between samples still hits it.
    expect(eraserTouches(s, { x: 50, y: -50 }, { x: 50, y: 50 }, 1)).toBe(true);
  });

  it("cuts a stroke in the middle into two pieces", () => {
    const pieces = cutStroke(horizontal(), { x: 50, y: 0 }, { x: 50, y: 0 }, 10)!;
    expect(pieces).toHaveLength(2);
    const [left, right] = pieces;
    expect(Math.max(...left!.map((p) => p.x))).toBeLessThan(50 - 10);
    expect(Math.min(...right!.map((p) => p.x))).toBeGreaterThan(50 + 10);
  });

  it("trims a stroke end into one piece", () => {
    const pieces = cutStroke(horizontal(), { x: 100, y: 0 }, { x: 100, y: 0 }, 10)!;
    expect(pieces).toHaveLength(1);
  });

  it("removes the whole stroke when the eraser covers it", () => {
    expect(cutStroke(horizontal(), { x: -20, y: 0 }, { x: 120, y: 0 }, 10)).toEqual([]);
  });

  it("returns null when the stroke is untouched", () => {
    expect(cutStroke(horizontal(), { x: 50, y: 40 }, { x: 60, y: 40 }, 5)).toBeNull();
  });
});

const pen: PointerInfo = { pointerType: "pen", shift: false };
const sample = (x: number, y: number) => ({ x, y, pressure: 0.5, time: 0 });

function editorWithLine(state: Partial<ToolState> = {}) {
  const changes: Change[] = [];
  const editor = new Editor({ onCommit: (c) => changes.push(c) });
  editor.pointerDown(sample(0, 0), pen);
  editor.pointerMove([sample(100, 0)]);
  editor.pointerUp();
  editor.setToolState({ ...DEFAULT_TOOL_STATE, ...state });
  return { editor, changes };
}

describe("Editor eraser", () => {
  it("partial mode splits strokes and undo restores them", () => {
    const { editor, changes } = editorWithLine({ tool: "eraser", eraserMode: "partial" });
    const original = [...editor.scene][0];
    editor.pointerDown(sample(50, -30), pen);
    editor.pointerMove([sample(50, 30)]);
    editor.pointerUp();

    expect(editor.scene.size).toBe(2);
    expect(changes).toHaveLength(2);
    editor.undo(changes[1]!.id);
    expect([...editor.scene]).toEqual([original]);
    editor.redo(changes[1]!.id);
    expect(editor.scene.size).toBe(2);
  });

  it("stroke mode removes whole strokes", () => {
    const { editor } = editorWithLine({ tool: "eraser", eraserMode: "stroke" });
    editor.pointerDown(sample(50, 0), pen);
    editor.pointerUp();
    expect(editor.scene.size).toBe(0);
  });

  it("the pen's eraser button removes whole strokes when drawing with the pen", () => {
    const { editor } = editorWithLine({ tool: "pen", eraserMode: "stroke" });
    editor.pointerDown(sample(50, -30), { ...pen, eraserButton: true });
    editor.pointerMove([sample(50, 30)]);
    editor.pointerUp();
    expect(editor.scene.size).toBe(0);
  });

  it("erasing nothing records no change", () => {
    const { editor, changes } = editorWithLine({ tool: "eraser" });
    editor.pointerDown(sample(10, 80), pen);
    editor.pointerMove([sample(90, 80)]);
    editor.pointerUp();
    expect(changes).toHaveLength(1);
  });

  it("shows the eraser circle while erasing", () => {
    const { editor } = editorWithLine({ tool: "eraser" });
    editor.pointerDown(sample(10, 80), pen);
    expect(editor.liveEraser).toEqual({
      x: 10,
      y: 80,
      radius: DEFAULT_TOOL_STATE.widths.eraser / 2,
    });
    editor.pointerUp();
    expect(editor.liveEraser).toBeNull();
  });
});
