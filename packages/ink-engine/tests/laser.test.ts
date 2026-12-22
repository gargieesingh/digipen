import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, LASER_FADE_MS, LaserTrail, laserOpacity } from "../src";

describe("laser trail", () => {
  it("holds points for eighteen seconds and fades over the final two", () => {
    expect(LASER_FADE_MS).toBe(20000);
    const p = { x: 0, y: 0, t: 1000 };
    expect(laserOpacity(p, 1000)).toBe(1);
    expect(laserOpacity(p, 20000)).toBeCloseTo(0.5);
    expect(laserOpacity(p, 21000)).toBe(0);
    expect(laserOpacity(p, 90000)).toBe(0);
  });

  it("prunes faded points and reports when nothing is visible", () => {
    const trail = new LaserTrail();
    trail.start({ x: 0, y: 0, t: 0 });
    trail.add({ x: 1, y: 0, t: 1000 });
    trail.add({ x: 2, y: 0, t: 1500 });
    expect(trail.prune(1500)).toBe(true);
    // At 20600 the point from t=0 has faded but is kept as the start of the visible line.
    expect(trail.prune(20600)).toBe(true);
    expect(trail.visible[0]!.map((p) => p.t)).toEqual([0, 1000, 1500]);
    // At 21100 only t=1500 is visible; t=1000 is kept before it, t=0 is dropped.
    expect(trail.prune(21100)).toBe(true);
    expect(trail.visible[0]!.map((p) => p.t)).toEqual([1000, 1500]);
    expect(trail.prune(21600)).toBe(false);
    expect(trail.visible).toEqual([]);
  });

  it("is drawn by the laser tool and never touches the scene", () => {
    const changes: unknown[] = [];
    const editor = new Editor({ onCommit: (c) => changes.push(c) });
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "laser" });
    const pen = { pointerType: "pen" as const, shift: false };
    editor.pointerDown({ x: 0, y: 0, pressure: 0.5, time: 10 }, pen);
    editor.pointerMove([{ x: 50, y: 0, pressure: 0.5, time: 20 }]);
    expect(editor.isActive).toBe(true);
    editor.pointerUp();
    expect(editor.scene.size).toBe(0);
    expect(changes).toHaveLength(0);
    expect(editor.laser.visible[0]).toHaveLength(2);
  });
});
