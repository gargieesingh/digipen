import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, LASER_FADE_MS, LaserTrail, laserOpacity } from "../src";

describe("laser trail", () => {
  it("holds a trail briefly and fades to zero within three seconds", () => {
    expect(LASER_FADE_MS).toBe(3000);
    const p = { x: 0, y: 0, t: 1000 };
    expect(laserOpacity(p, 1000)).toBe(1);
    expect(laserOpacity(p, 3400)).toBeCloseTo(0.5);
    expect(laserOpacity(p, 4000)).toBe(0);
    expect(laserOpacity(p, 90000)).toBe(0);
  });

  it("keeps a stroke continuous until it has fully faded", () => {
    const trail = new LaserTrail();
    trail.start({ x: 0, y: 0, t: 0 });
    trail.add({ x: 1, y: 0, t: 1000 });
    trail.add({ x: 2, y: 0, t: 1500 });
    expect(trail.prune(3400)).toBe(true);
    expect(trail.visible[0]!.map((p) => p.t)).toEqual([0, 1000, 1500]);
    trail.start({ x: 10, y: 10, t: 3500 });
    expect(trail.prune(4500)).toBe(true);
    expect(trail.visible[0]!.map((p) => p.t)).toEqual([3500]);
    expect(trail.prune(6500)).toBe(false);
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
