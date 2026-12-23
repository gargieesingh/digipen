import { describe, expect, it } from "vitest";
import {
  bindArrow,
  constrainShape,
  pointInPolygon,
  resolveArrow,
  Scene,
  shapeBBox,
  shapeOutline,
  shapeTouches,
  type ShapeElement,
} from "../src";

function diamond(): ShapeElement {
  const from = { x: 0, y: 0 };
  const to = { x: 100, y: 80 };
  return {
    id: "diamond",
    kind: "shape",
    shape: "diamond",
    from,
    to,
    filled: false,
    sketch: true,
    style: { color: "#000000", width: 4 },
    bbox: shapeBBox("diamond", from, to, 4),
  };
}

describe("diamond", () => {
  it("has four sides, soft corners and a selectable sketch interior", () => {
    const d = diamond();
    const outline = shapeOutline(d.shape, d.from, d.to, d.style.width);
    expect(pointInPolygon({ x: 50, y: 40 }, outline)).toBe(true);
    expect(pointInPolygon({ x: 2, y: 2 }, outline)).toBe(false);
    expect(shapeTouches(d, { x: 50, y: 40 }, { x: 50, y: 40 }, 1)).toBe(true);
    const outlineOnly = { ...d, sketch: false };
    expect(shapeTouches(outlineOnly, { x: 50, y: 40 }, { x: 50, y: 40 }, 1)).toBe(false);
    expect(constrainShape("diamond", d.from, d.to, true)).toEqual({ x: 100, y: 100 });
  });

  it("supports existing arrow bindings and follows the diamond when moved", () => {
    const d = diamond();
    const scene = new Scene();
    scene.add(d);
    const from = { x: 50, y: 40 };
    const to = { x: 200, y: 40 };
    const arrow: ShapeElement = {
      id: "arrow",
      kind: "shape",
      shape: "arrow",
      from,
      to,
      filled: false,
      style: d.style,
      bbox: shapeBBox("arrow", from, to, 4),
    };
    const bound = bindArrow(arrow, scene, to);
    expect(bound.startBinding).toBe(d.id);
    expect(bound.from.x).toBeGreaterThan(100);
    const movedFrom = { x: 20, y: 20 };
    const movedTo = { x: 120, y: 100 };
    scene.remove(d.id);
    scene.add({
      ...d,
      from: movedFrom,
      to: movedTo,
      bbox: shapeBBox("diamond", movedFrom, movedTo, 4),
    });
    const moved = resolveArrow(bound, scene);
    expect(moved.startBinding).toBe(d.id);
    expect(moved.from.x).toBeGreaterThan(bound.from.x);
    expect(moved.from.y).toBeCloseTo(60);
  });
});
