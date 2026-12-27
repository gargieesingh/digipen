import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  LaserLayer,
  LASER_FADE_MS,
  LaserTrail,
  laserOpacity,
} from "../src";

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

it("does not re-blur a held or fading trail, and only draws the appended segment", () => {
  const line = vi.fn();
  const stroke = vi.fn();
  const noop = vi.fn();
  const layer = {
    setTransform: noop,
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: line,
    quadraticCurveTo: line,
    stroke,
    canvas: { width: 800, height: 600 },
  };
  const createElement = vi.fn(() => ({ getContext: () => layer }));
  vi.stubGlobal("document", { createElement });
  const ctx = {
    ...layer,
    getTransform: () => ({ a: 1 }),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  const cache = new LaserLayer();
  try {
    const trail = new LaserTrail();
    const invalidate = vi.fn();
    trail.start({ x: 0, y: 0, t: 0 });
    for (let x = 1; x <= 1000; x++) trail.add({ x, y: 5, t: x });
    cache.paint(ctx, trail, 1000, invalidate);
    expect(line).toHaveBeenCalledTimes(1000);
    cache.paint(ctx, trail, 1001, invalidate);
    expect(stroke).toHaveBeenCalledTimes(2);
    expect(invalidate).not.toHaveBeenCalled();
    trail.add({ x: 1001, y: 10, t: 1002 });
    cache.paint(ctx, trail, 1002, invalidate);
    expect(line).toHaveBeenCalledTimes(1001);
    trail.end(1003);
    expect(trail.nextFrameDelay(1003)).toBe(1800);
    cache.paint(ctx, trail, 3403, invalidate);
    expect(stroke).toHaveBeenCalledTimes(4);
    expect(invalidate).toHaveBeenCalledOnce();
    cache.paint(ctx, trail, 4003, invalidate);
    expect(trail.visible).toHaveLength(0);
    trail.start({ x: 1, y: 1, t: 4200 });
    cache.paint(ctx, trail, 4201, invalidate);
    expect(createElement).toHaveBeenCalledTimes(2);
  } finally {
    cache.dispose();
    vi.unstubAllGlobals();
  }
});
