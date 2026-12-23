import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, shapeTouches } from "../src";
import { sketchLines } from "../src/sketch";

describe("sketch fill", () => {
  it("generates fine nonuniform diagonal marks and no marks for flat paths", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const lines = sketchLines(points, 4);
    expect(lines.length).toBeGreaterThan(50);
    for (const mark of lines) {
      expect(mark.end.x - mark.start.x).toBeGreaterThan(95);
      expect(mark.end.y - mark.start.y).toBe(-108);
      expect(mark.width).toBeLessThan(1.3);
      expect(mark.opacity).toBeLessThan(0.52);
    }
    expect(new Set(lines.map((mark) => mark.width)).size).toBeGreaterThan(1);
    expect(new Set(lines.map((mark) => mark.opacity)).size).toBeGreaterThan(1);
    expect(sketchLines(points, 4)).toEqual(lines);
    expect(sketchLines(points.slice(0, 2), 4)).toEqual([]);
  });

  it("commits sketch as a distinct, selectable closed-shape fill", () => {
    const editor = new Editor();
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "shape", sketch: true, filled: true });
    editor.pointerDown(
      { x: 0, y: 0, pressure: 0.5, time: 10 },
      { pointerType: "pen", shift: false },
    );
    editor.pointerMove([{ x: 100, y: 100, pressure: 0.5, time: 20 }]);
    editor.pointerUp();
    const element = [...editor.scene][0];
    if (element?.kind !== "shape") throw new Error("Expected shape");
    expect(element.sketch).toBe(true);
    expect(element.filled).toBe(false);
    expect(shapeTouches(element, { x: 50, y: 50 }, { x: 50, y: 50 }, 1)).toBe(true);
  });

  it("does not fill an open arrow", () => {
    const editor = new Editor();
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "shape", shape: "arrow", sketch: true });
    editor.pointerDown(
      { x: 0, y: 0, pressure: 0.5, time: 10 },
      { pointerType: "pen", shift: false },
    );
    editor.pointerMove([{ x: 100, y: 100, pressure: 0.5, time: 20 }]);
    editor.pointerUp();
    const element = [...editor.scene][0];
    if (element?.kind !== "shape") throw new Error("Expected shape");
    expect(element.sketch).toBe(false);
  });
});
