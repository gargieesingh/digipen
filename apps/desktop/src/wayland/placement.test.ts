import { expect, it } from "vitest";
import { Editor } from "@digipen/ink-engine";
import { placeField } from "./placement";

it("keeps a large text editor inside a resized output", () => {
  const at = { x: 1900, y: 1050 };
  const field = { width: 375, height: 144 };
  expect(placeField(at, { width: 800, height: 600 }, field)).toEqual({ x: 425, y: 456 });
  expect(placeField(at, { width: 320, height: 200 }, field)).toEqual({ x: 0, y: 56 });
  expect(placeField({ x: -8, y: 5 }, { width: 800, height: 600 }, field)).toEqual({ x: 0, y: 92 });
});

it.each([
  [797, 596],
  [1, 1],
  [797, 1],
  [1, 596],
])("commits a new text label at its visible origin from %i,%i", (x, y) => {
  const editor = new Editor();
  const at = { x, y };
  editor.beginTextEdit(at);
  for (const width of [800, 650]) {
    const origin = placeField(at, { width, height: 600 }, { width: 240, height: 100 });
    editor.setEditingText("Hello\nWorld", origin);
    expect(editor.editingText?.at).toEqual(origin);
  }
  const preview = editor.editingText!;
  const change = editor.commitText(preview.text)!;
  const label = [...editor.scene][0];
  if (label?.kind !== "text") throw new Error("Expected text");
  expect(label.at).toEqual(preview.at);
  expect(label.bbox.maxX).toBeLessThanOrEqual(650);
  expect(label.bbox.maxY).toBeLessThanOrEqual(600);
  expect(editor.undo(change.id)).toBe(true);
  expect(editor.redo(change.id)).toBe(true);
  expect([...editor.scene]).toEqual([label]);
  editor.beginTextEdit(label.at, label);
  editor.setEditingText("Updated", { x: 100, y: 200 });
  editor.commitText("Updated");
  const updated = [...editor.scene][0];
  expect(updated?.kind === "text" && updated.at).toEqual(label.at);
});
