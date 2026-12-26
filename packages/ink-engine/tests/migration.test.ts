import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, LASER_FADE_MS } from "../src";

const pen = { pointerType: "pen", shift: false } as const;
const sample = (x: number) => ({ x, y: 40, pressure: 0.75, time: x });

describe("desktop migration baseline", () => {
  it.each(["pen", "highlighter"] as const)("commits %s only once after capture loss", (tool) => {
    const ids: string[] = [];
    const editor = new Editor({ onCommit: (change) => ids.push(change.id) });
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool });
    editor.pointerDown(sample(10), pen);
    editor.pointerMove([sample(20), sample(30)]);
    editor.setPredicted([sample(200)]);
    editor.pointerUp(40);
    editor.pointerUp(41);
    expect(ids).toHaveLength(1);
    const element = [...editor.scene][0];
    if (element?.kind !== "stroke") throw new Error("Expected a stroke");
    expect(element.tool).toBe(tool);
    expect(element.points.map((p) => p.x)).toEqual([10, 20, 30]);
    expect(editor.undo(ids[0]!)).toBe(true);
    expect(editor.scene.size).toBe(0);
    expect(editor.redo(ids[0]!)).toBe(true);
    expect([...editor.scene]).toEqual([element]);
  });

  it("keeps laser contact visible and expires the group without history", () => {
    const editor = new Editor();
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "laser" });
    editor.pointerDown(sample(10), pen);
    expect(editor.laser.opacity(10000)).toBe(1);
    editor.pointerUp(10000);
    editor.laser.start({ x: 50, y: 50, t: 10100 });
    expect(editor.laser.visible).toHaveLength(2);
    editor.laser.end(11000);
    editor.laser.prune(11000 + LASER_FADE_MS + 1);
    expect(editor.laser.visible).toHaveLength(0);
    expect(editor.scene.size).toBe(0);
  });
});
