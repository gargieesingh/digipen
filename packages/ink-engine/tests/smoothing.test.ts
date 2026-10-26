import { describe, expect, it } from "vitest";
import { outlineToSvgPath, strokeOutline, type Point } from "../src";

const line: Point[] = Array.from({ length: 20 }, (_, i) => ({ x: i * 5, y: 0, p: 0.5, t: i }));

describe("stroke smoothing", () => {
  it("produces a closed outline around the stroke", () => {
    const outline = strokeOutline(line, {
      tool: "pen",
      width: 8,
      smoothing: "low",
      complete: true,
    });
    expect(outline.length).toBeGreaterThan(10);
    const ys = outline.map(([, y]) => y);
    // The outline surrounds the line: points above and below it, within the width.
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.max(...ys)).toBeGreaterThan(0);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(4.5);
  });

  it("makes pressure change pen width but not highlighter width", () => {
    const heavy = line.map((p) => ({ ...p, p: 1 }));
    const light = line.map((p) => ({ ...p, p: 0.1 }));
    const span = (points: Point[], tool: "pen" | "highlighter") =>
      Math.max(
        ...strokeOutline(points, { tool, width: 10, smoothing: "off", complete: true }).map(
          ([, y]) => Math.abs(y),
        ),
      );
    expect(span(heavy, "pen")).toBeGreaterThan(span(light, "pen"));
    expect(span(heavy, "highlighter")).toBeCloseTo(span(light, "highlighter"), 5);
  });

  it("converts outlines to closed SVG paths", () => {
    expect(outlineToSvgPath([])).toBe("");
    const path = outlineToSvgPath([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(path.startsWith("M")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
  });
});
