import { describe, expect, it } from "vitest";
import { pencilTrace } from "../src/pencil";

describe("pencil outlines", () => {
  it("adds gentle imperfections without moving the line endpoints", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ];
    const trace = pencilTrace(points, false, 4);
    expect(trace[0]).toEqual(points[0]);
    expect(trace[trace.length - 1]).toEqual(points[1]);
    expect(trace.some((p) => Math.abs(p.y) > 0.5)).toBe(true);
    expect(trace.every((p) => Math.abs(p.y) <= 1.46)).toBe(true);
  });

  it("keeps the same texture on redraw and translation", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
    ];
    const trace = pencilTrace(points, true, 4);
    expect(pencilTrace(points, true, 4)).toEqual(trace);
    const translated = points.map((p) => ({ x: p.x + 20, y: p.y - 10 }));
    const moved = pencilTrace(translated, true, 4);
    moved.forEach((p, i) => {
      expect(p.x).toBeCloseTo(trace[i]!.x + 20);
      expect(p.y).toBeCloseTo(trace[i]!.y - 10);
    });
    expect(pencilTrace(points, true, 4, 1)).not.toEqual(trace);
  });
});
