import { expect, it } from "vitest";
import { StrokeRelay, localSamples, type Segment } from "./strokeRelay";

const screens = [
  { position: { x: 0, y: 0 }, size: { width: 1920, height: 1080 } },
  { position: { x: -1600, y: -200 }, size: { width: 1600, height: 1000 } },
  { position: { x: 1920, y: 0 }, size: { width: 2560, height: 1440 } },
];
const point = (x: number, y = 100) => ({ x, y, pressure: 0.8, time: 100 });
const pen = { pointerType: "pen", shift: false } as const;

it.each(["pen", "highlighter", "laser", "eraser"] as const)(
  "routes a captured %s across a mixed-DPI seam once per batch",
  async (tool) => {
    const received: Segment[] = [];
    const relay = new StrokeRelay(
      async (target, payload) => {
        expect(target).toBe("overlay-1");
        received.push(payload);
      },
      screens,
      0,
    );
    relay.begin(tool, pen);
    expect(relay.move(point(40), [point(10)], 1.5)).toBeUndefined();
    const group = relay.move(point(10), [point(-10), point(-20)], 1.5);
    relay.move(point(-20), [point(5)], 1.5);
    await relay.finish();
    expect(received.map((p) => [p.start, p.end])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
    expect(group).toBeTruthy();
    expect(received.every((p) => p.group === group)).toBe(true);
    expect(localSamples(received[0]!, 1.25)).toEqual([
      point(1292, 280),
      point(1268, 280),
      point(1256, 280),
    ]);
  },
);
it("routes in reverse and keeps ordinary local edits out of IPC", async () => {
  const labels: string[] = [];
  const relay = new StrokeRelay(
    async (target) => {
      labels.push(target);
    },
    screens,
    2,
  );
  relay.begin("pen", pen);
  relay.move(point(200), [point(4)], 1);
  await relay.finish();
  expect(labels).toEqual([]);
  relay.begin("pen", pen);
  relay.move(point(4), [point(-40)], 1);
  await relay.finish();
  expect(labels).toEqual(["overlay-0", "overlay-0"]);
});
