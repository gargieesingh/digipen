import { expect, it } from "vitest";
import { drawShape, shapeBBox, shapeOutline, shapeTouches } from "../src";
import type { ShapeElement } from "../src";

const from = { x: 20, y: 20 };
const to = { x: 180, y: 180 };
const diamond: ShapeElement = {
  id: "fixture-1",
  kind: "shape",
  shape: "diamond",
  from,
  to,
  style: { width: 4, color: "#123456" },
  filled: true,
  bbox: shapeBBox("diamond", from, to, 4),
};

function record(element: ShapeElement) {
  const commands: unknown[][] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get(_, key) {
      return (...args: unknown[]) => commands.push([key, ...args]);
    },
    set: (_, key, value) => {
      commands.push([key, value]);
      return true;
    },
  });
  drawShape(ctx, element);
  return commands;
}

it("replays the same rounded diamond with stable fill and hit targets", () => {
  const center = { x: 100, y: 100 };
  expect(shapeTouches(diamond, center, center, 1)).toBe(true);
  expect(shapeTouches(diamond, from, from, 1)).toBe(false);
  const solid = record(diamond);
  expect(solid).toContainEqual(["fillStyle", "#123456"]);
  expect(solid).toContainEqual(["fill"]);
  const sketch = record({ ...diamond, sketch: true });
  expect(sketch).toContainEqual(["clip"]);
  expect(sketch).toEqual(record({ ...diamond, sketch: true }));
  expect(solid).toEqual(record(diamond));
});

it("reports synthetic geometry time separately from display latency", () => {
  const times: number[] = [];
  for (let i = 0; i < 55; i++) {
    const start = performance.now();
    for (let j = 0; j < 100; j++) shapeOutline("diamond", from, to, 4);
    if (i >= 5) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  console.info("100 diamond outlines (ms)", { p50: times[24], p95: times[47] });
  expect(times).toHaveLength(50);
});
