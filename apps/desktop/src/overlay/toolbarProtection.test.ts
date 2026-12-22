import { describe, expect, it } from "vitest";
import { crossesToolbar, type PixelRect } from "./toolbarProtection";

const protectedRects: PixelRect[] = [
  [100, 10, 500, 50],
  [220, 55, 380, 95],
];

describe("toolbar pointer protection", () => {
  it("blocks starting a stroke on the toolbar or compact shape panel", () => {
    const bar = { x: 120, y: 20 };
    const panel = { x: 250, y: 70 };
    expect(crossesToolbar(bar, bar, protectedRects, 1)).toBe(true);
    expect(crossesToolbar(panel, panel, protectedRects, 1)).toBe(true);
  });

  it("stops a captured pen crossing the toolbar even between samples", () => {
    expect(crossesToolbar({ x: 50, y: 30 }, { x: 550, y: 30 }, protectedRects, 1)).toBe(true);
  });

  it("does not block drawing alongside a narrow popup or once the toolbar hides", () => {
    const start = { x: 110, y: 65 };
    const end = { x: 190, y: 90 };
    expect(crossesToolbar(start, end, protectedRects, 1)).toBe(false);
    expect(crossesToolbar({ x: 50, y: 30 }, { x: 550, y: 30 }, [], 1)).toBe(false);
  });

  it("converts CSS pointer coordinates to physical pixels on scaled monitors", () => {
    const point = { x: 80, y: 15 };
    expect(crossesToolbar(point, point, protectedRects, 1.5)).toBe(true);
    expect(crossesToolbar(point, point, protectedRects, 1)).toBe(false);
  });
});
