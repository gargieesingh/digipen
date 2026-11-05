import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  Editor,
  TEXT_LINE_HEIGHT,
  approximateMeasure,
  textBBox,
  type Change,
  type PointerInfo,
  type TextEditRequest,
  type TextElement,
  type ToolState,
} from "../src";

const pen: PointerInfo = { pointerType: "pen", shift: false };
const sample = (x: number, y: number) => ({ x, y, pressure: 0.5, time: 0 });

function setup(patch: Partial<ToolState> = {}) {
  const changes: Change[] = [];
  const edits: (TextEditRequest | null)[] = [];
  const editor = new Editor(
    { onCommit: (c) => changes.push(c), onTextEdit: (r) => edits.push(r) },
    { measureLine: approximateMeasure },
  );
  editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "text", color: "#111827", ...patch });
  return { editor, changes, edits };
}

const tap = (editor: Editor, x: number, y: number) => {
  editor.pointerDown(sample(x, y), pen);
  editor.pointerUp();
};

const texts = (editor: Editor) =>
  [...editor.scene].filter((e): e is TextElement => e.kind === "text");

describe("text bounding box", () => {
  it("covers every line", () => {
    const box = textBBox("ab\nabcd", { x: 10, y: 20 }, 20, approximateMeasure);
    expect(box.minX).toBe(10);
    expect(box.maxX).toBeCloseTo(10 + approximateMeasure("abcd", 20));
    expect(box.maxY).toBe(20 + 2 * 20 * TEXT_LINE_HEIGHT);
  });
});

describe("Editor text tool", () => {
  it("a tap opens a text box with the current color and text size", () => {
    const { editor, edits } = setup({ widths: { ...DEFAULT_TOOL_STATE.widths, text: 36 } });
    tap(editor, 50, 60);
    expect(edits[0]).toEqual({
      id: null,
      at: { x: 50, y: 60 },
      fontSize: 36,
      color: "#111827",
      text: "",
    });
    expect(editor.isActive).toBe(false);
  });

  it("committing adds the text as one undoable change", () => {
    const { editor, changes, edits } = setup();
    tap(editor, 50, 60);
    editor.setEditingText("Hello\nworld  ");
    editor.commitText(editor.editingText!.text);
    expect(edits[edits.length - 1]).toBeNull();
    const [text] = texts(editor);
    expect(text?.text).toBe("Hello\nworld");
    expect(changes).toHaveLength(1);
    editor.undo(changes[0]!.id);
    expect(editor.scene.size).toBe(0);
  });

  it("empty text adds nothing", () => {
    const { editor, changes } = setup();
    tap(editor, 50, 60);
    editor.commitText("   ");
    expect(editor.scene.size).toBe(0);
    expect(changes).toHaveLength(0);
  });

  it("tapping elsewhere finishes the text without starting new text", () => {
    const { editor, edits } = setup();
    tap(editor, 50, 60);
    editor.setEditingText("Hi");
    tap(editor, 300, 300);
    expect(texts(editor).map((t) => t.text)).toEqual(["Hi"]);
    expect(editor.editingText).toBeNull();
    expect(edits.filter((e) => e !== null)).toHaveLength(1);
  });

  it("double-click edits existing text; emptying it removes it", () => {
    const { editor, changes } = setup();
    tap(editor, 50, 60);
    editor.commitText("Hello");
    editor.setToolState({ ...DEFAULT_TOOL_STATE, tool: "select" });
    expect(editor.doubleClick({ x: 55, y: 65 })).toBe(true);
    expect(editor.editingText?.text).toBe("Hello");
    editor.commitText("Hello there");
    expect(texts(editor).map((t) => t.text)).toEqual(["Hello there"]);
    expect(editor.doubleClick({ x: 55, y: 65 })).toBe(true);
    editor.commitText("");
    expect(editor.scene.size).toBe(0);
    // add, edit, remove
    expect(changes).toHaveLength(3);
    editor.undo(changes[2]!.id);
    expect(texts(editor).map((t) => t.text)).toEqual(["Hello there"]);
  });

  it("tapping existing text with the text tool edits it", () => {
    const { editor } = setup();
    tap(editor, 50, 60);
    editor.commitText("Edit me");
    tap(editor, 55, 65);
    expect(editor.editingText?.id).toBe(texts(editor)[0]!.id);
  });

  it("double-click on empty space does nothing", () => {
    const { editor } = setup();
    expect(editor.doubleClick({ x: 5, y: 5 })).toBe(false);
  });
});
