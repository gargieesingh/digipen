import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, shapeTouches } from "../src";
import { sketchLines } from "../src/sketch";

describe("sketch fill", () => {
  it("generates evenly spaced diagonal pencil marks and no marks for flat paths", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const lines = sketchLines(points, 4);
    expect(lines.length).toBeGreaterThan(10);
    for (const [start, end] of lines) {
      expect(end!.x - start!.x).toBe(100);
      expect(end!.y - start!.y).toBe(-100);
    }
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
