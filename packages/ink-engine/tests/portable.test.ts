import { expect, it } from "vitest";
import { Editor, LocalHistory, nextInkColor, nextInkWidth, strokeOutline } from "../src";

it("shares palette and width controls without mutating the previous state", () => {
  const editor = new Editor();
  const original = editor.toolState;
  const next = nextInkWidth(original);
  expect(original.widths.pen).toBe(4);
  expect(next.widths.pen).toBe(8);
  expect(nextInkColor("#EF4444")).toBe("#3b82f6");
  expect(nextInkColor("#22c55e")).toBe("#ef4444");
});

it("measures live input through outline generation on a synthetic pen trace", () => {
  const history = new LocalHistory();
  let time = 0;
  const editor = new Editor({ onCommit: ({ id }) => history.record(id) }, { now: () => time });
  const times: number[] = [];
  for (let run = 0; run < 6; run++) {
    editor.pointerDown({ x: 0, y: 30, pressure: 0.5, time }, { pointerType: "pen", shift: false });
    for (let x = 1; x <= 256; x++) {
      time += 8;
      const start = performance.now();
      editor.pointerMove([{ x, y: 30 + Math.sin(x / 8) * 12, pressure: x / 256, time }]);
      const live = editor.liveStroke!;
      const outline = strokeOutline(live.points, { ...live, complete: false });
      if (run > 0) times.push(performance.now() - start);
      expect(outline.length).toBeGreaterThan(0);
    }
    editor.pointerUp();
  }
  expect(editor.scene.size).toBe(6);
  for (let i = 0; i < 6; i++) history.undo(editor);
  expect(editor.scene.size).toBe(0);
  times.sort((a, b) => a - b);
  console.info("Synthetic input to outline (ms), excluding paint", {
    p50: times[Math.ceil(times.length * 0.5) - 1],
    p95: times[Math.ceil(times.length * 0.95) - 1],
  });
});
