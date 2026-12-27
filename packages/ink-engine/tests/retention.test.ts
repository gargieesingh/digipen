import { expect, it } from "vitest";
import { Editor, LocalHistory } from "../src";

const pen = { pointerType: "pen", shift: false } as const;

function draw(editor: Editor, x: number) {
  const p = { x, y: 100, pressure: 0.5, time: x };
  editor.pointerDown(p, pen);
  editor.pointerMove([{ ...p, x: x + 10, time: x + 1 }]);
  editor.pointerUp(x + 2);
}

it.each([0, 63, 64, 65, 1000])("retains reachable edits after %i discarded branches", (n) => {
  const history = new LocalHistory();
  const editor = new Editor({ onCommit: ({ id }) => history.record(id) });
  draw(editor, 1);
  const original = [...editor.scene];
  for (let i = 0; i < n; i++) {
    draw(editor, 100 + 5 * i);
    history.undo(editor);
  }
  expect([...editor.scene]).toEqual(original);
  history.undo(editor);
  expect(editor.scene.size).toBe(0);
  history.redo(editor);
  expect([...editor.scene]).toEqual(original);
});

it("rejects duplicate applications and an abandoned redo", () => {
  const ids: string[] = [];
  const editor = new Editor({ onCommit: ({ id }) => ids.push(id) });
  draw(editor, 1);
  const id = ids[0]!;
  expect(editor.redo(id)).toBe(false);
  expect(editor.undo(id)).toBe(true);
  expect(editor.undo(id)).toBe(false);
  draw(editor, 10);
  expect(editor.redo(id)).toBe(false);
  expect(editor.scene.size).toBe(1);
});

it("undoes and redoes the most recent 25 edits, including clear", () => {
  const history = new LocalHistory();
  const editor = new Editor({ onCommit: ({ id }) => history.record(id) });
  for (let n = 0; n < 30; n++) draw(editor, n);
  editor.clearAll();
  for (let n = 0; n < 30; n++) history.undo(editor);
  expect(editor.scene.size).toBe(6);
  for (let n = 0; n < 24; n++) history.redo(editor);
  expect(editor.scene.size).toBe(30);
  history.redo(editor);
  expect(editor.scene.size).toBe(0);
});
