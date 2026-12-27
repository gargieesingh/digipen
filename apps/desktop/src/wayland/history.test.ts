import { expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor } from "@digipen/ink-engine";
import { LocalHistory } from "./history";

it("shares shape and pen edits and invalidates redo on a new branch", () => {
  const history = new LocalHistory();
  const editor = new Editor({ onCommit: ({ id }) => history.record(id) });
  const point = { x: 50, y: 110, time: 1, pressure: 0.4 };
  const pen = { pointerType: "pen", shift: false } as const;
  editor.pointerDown(point, pen);
  editor.pointerUp(2);
  editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "shape", shape: "diamond" });
  editor.pointerDown(point, pen);
  editor.pointerMove([{ ...point, x: 180, y: 210, time: 3 }]);
  editor.pointerUp(4);
  const original = [...editor.scene];
  expect(original.map((item) => item.kind)).toEqual(["stroke", "shape"]);
  editor.clearAll();
  history.undo(editor);
  expect([...editor.scene]).toEqual(original);
  history.redo(editor);
  expect(editor.scene.size).toBe(0);
  history.undo(editor);
  history.undo(editor);
  editor.beginTextEdit(point);
  editor.commitText("Label");
  history.redo(editor);
  expect([...editor.scene].map((item) => item.kind)).toEqual(["stroke", "text"]);
});

it("keeps 25 steps and leaves a rejected undo available", () => {
  const history = new LocalHistory();
  for (let i = 0; i < 30; i++) history.record(String(i));
  history.undo({ undo: () => false });
  const seen: string[] = [];
  for (let i = 0; i < 30; i++) {
    history.undo({ undo: (id) => seen.push(id) > 0 });
  }
  expect(seen).toEqual(Array.from({ length: 25 }, (_, i) => String(29 - i)));
});
