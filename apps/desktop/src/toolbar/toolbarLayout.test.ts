import { describe, it, expect } from "vitest";
import { placeBar, placePopup } from "./toolbarLayout";
const view = { width: 1280, height: 720 };
describe("floating toolbar", () => {
  it("centers on the selected edge without depending on a popup", () => {
    const top = placeBar(view, { width: 552, height: 44 }, false, null);
    const right = placeBar(view, { width: 44, height: 552 }, true, null);
    expect(top.left + top.width / 2).toBe(640);
    expect(top.top).toBe(8);
    expect(right.left + right.width).toBe(1272);
    expect(right.top + right.height / 2).toBe(360);
  });
  it("folds into the grip end on either edge and after dragging", () => {
    for (const vertical of [false, true]) {
      const size = vertical ? { width: 44, height: 560 } : { width: 560, height: 44 };
      for (const center of [null, { x: 700, y: 400 }, { x: 1279, y: 719 }, { x: 0, y: 0 }]) {
        const full = placeBar(view, size, vertical, center);
        const compact = placeBar(view, size, vertical, center, { width: 44, height: 44 });
        expect(compact.left).toBe(full.left);
        expect(compact.top).toBe(full.top);
        expect(compact.width).toBe(44);
        expect(compact.height).toBe(44);
      }
    }
  });
  it("keeps a horizontal size picker beside a vertical bar at either edge", () => {
    for (const x of [0, 1280]) {
      const bar = placeBar(view, { width: 44, height: 552 }, true, { x, y: 0 });
      const picker = placePopup(view, { width: 182, height: 46 }, true, bar, { x, y: 0 });
      expect(picker.width).toBe(182);
      expect(picker.top).toBe(8);
      if (x === 0) expect(picker.left).toBe(bar.left + bar.width + 6);
      else expect(picker.left + picker.width).toBe(bar.left - 6);
    }
  });
  it("flips above a floating bottom toolbar and clamps at the corner", () => {
    const bar = placeBar(view, { width: 552, height: 44 }, false, { x: 1800, y: 1100 });
    const popup = placePopup(view, { width: 430, height: 46 }, false, bar, { x: 1260, y: 690 });
    expect(popup.left + popup.width).toBe(1272);
    expect(popup.top + popup.height).toBe(bar.top - 6);
  });
  it("fits a restored bar on a shorter display", () => {
    const bar = placeBar({ width: 800, height: 480 }, { width: 44, height: 552 }, true, {
      x: 100,
      y: 100,
    });
    expect(bar.height).toBeCloseTo(464);
    expect(bar.top).toBeCloseTo(8);
  });
});
