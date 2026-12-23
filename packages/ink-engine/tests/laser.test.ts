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

  it("keeps every point fully visible during an arbitrarily long contact", () => {
    const trail = new LaserTrail();
    trail.start({ x: 0, y: 0, t: 0 });
    trail.add({ x: 1, y: 0, t: 1000 });
    expect(trail.prune(9000)).toBe(true);
    expect(trail.opacity(9000)).toBe(1);
    trail.add({ x: 2, y: 0, t: 10000 });
    trail.end(15000);
    expect(trail.opacity(15000)).toBe(1);
    expect(trail.opacity(17400)).toBeCloseTo(0.5);
    expect(trail.visible[0]!.map((p) => p.t)).toEqual([0, 1000, 10000]);
    expect(trail.prune(18000)).toBe(false);
    expect(trail.visible).toEqual([]);
  });

  it("keeps consecutive visible strokes together until the latest lift", () => {
    const trail = new LaserTrail();
    trail.start({ x: 0, y: 0, t: 0 });
    trail.end(1000);
    expect(trail.opacity(3400)).toBeCloseTo(0.5);
    trail.start({ x: 10, y: 10, t: 3500 });
    expect(trail.opacity(9000)).toBe(1);
    expect(trail.visible).toHaveLength(2);
    trail.end(10000);
    expect(trail.prune(12999)).toBe(true);
    expect(trail.visible).toHaveLength(2);
    expect(trail.prune(13000)).toBe(false);
    trail.start({ x: 20, y: 20, t: 15000 });
    expect(trail.visible).toHaveLength(1);
  });

  it("starts fading at cancellation, even if the pen paused without moving", () => {
    const editor = new Editor();
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "laser" });
    editor.pointerDown(
      { x: 0, y: 0, pressure: 0.5, time: 10 },
      { pointerType: "pen", shift: false },
    );
    editor.cancel(10000);
    expect(editor.laser.opacity(10000)).toBe(1);
    expect(editor.laser.prune(13000)).toBe(false);
  });

  it("is drawn by the laser tool and never touches the scene", () => {
    const changes: unknown[] = [];
    const editor = new Editor({ onCommit: (c) => changes.push(c) });
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "laser" });
    const pen = { pointerType: "pen" as const, shift: false };
    editor.pointerDown({ x: 0, y: 0, pressure: 0.5, time: 10 }, pen);
    editor.pointerMove([{ x: 50, y: 0, pressure: 0.5, time: 20 }]);
    expect(editor.isActive).toBe(true);
    editor.pointerUp(5000);
    expect(editor.laser.opacity(5000)).toBe(1);
    expect(editor.scene.size).toBe(0);
    expect(changes).toHaveLength(0);
    expect(editor.laser.visible[0]).toHaveLength(2);
    expect(editor.laser.prune(8000)).toBe(false);
  });
});
