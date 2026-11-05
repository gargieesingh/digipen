import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_STATE, Editor, withDefaults, type Change, type PointerInfo } from "../src";

const pen: PointerInfo = { pointerType: "pen", shift: false };
const mouse: PointerInfo = { pointerType: "mouse", shift: false };
const sample = (x: number, y: number, pressure = 0.8) => ({ x, y, pressure, time: x });

function drawLine(editor: Editor, info: PointerInfo, pressure = 0.8) {
  editor.pointerDown(sample(0, 0, pressure), info);
  editor.pointerMove([sample(10, 0, pressure), sample(20, 0, pressure)]);
  editor.pointerUp();
}

describe("Editor pen tool", () => {
  it("adds a stroke with the current color and pen width", () => {
    const commits: Change[] = [];
    const editor = new Editor({ onCommit: (c) => commits.push(c) });
    editor.setToolState(withDefaults({ color: "#123456", widths: { pen: 6 } as never }));
    drawLine(editor, pen);

    const [element] = [...editor.scene];
    expect(element?.kind).toBe("stroke");
    expect(element?.style).toEqual({ color: "#123456", width: 6 });
    expect(commits).toHaveLength(1);
    expect(commits[0]!.after[0]!.element).toBe(element);
    expect(editor.isActive).toBe(false);
  });

  it("uses real pressure only for pens with pressure enabled", () => {
    const editor = new Editor();
    drawLine(editor, pen, 0.9);
    drawLine(editor, mouse, 0.9);
    editor.setToolState({ ...DEFAULT_TOOL_STATE, pressureEnabled: false });
    drawLine(editor, pen, 0.9);

    const [penStroke, mouseStroke, flatStroke] = [...editor.scene];
    const pressures = (e: typeof penStroke) =>
      e?.kind === "stroke" ? e.points.map((p) => p.p) : [];
    expect(pressures(penStroke)).toEqual([0.9, 0.9, 0.9]);
    expect(pressures(mouseStroke)).toEqual([0.5, 0.5, 0.5]);
    expect(pressures(flatStroke)).toEqual([0.5, 0.5, 0.5]);
  });

  it("shows the stroke live while drawing", () => {
    const editor = new Editor();
    editor.pointerDown(sample(0, 0), pen);
    editor.pointerMove([sample(5, 5)]);
    expect(editor.liveStroke?.points).toHaveLength(2);
    editor.pointerUp();
    expect(editor.liveStroke).toBeNull();
  });

  it("drops points that do not move", () => {
    const editor = new Editor();
    editor.pointerDown(sample(0, 0), pen);
    editor.pointerMove([sample(0.1, 0), sample(0.2, 0), sample(3, 0)]);
    expect(editor.liveStroke?.points).toHaveLength(2);
  });

  it("turns a tap into a dot", () => {
    const editor = new Editor();
    editor.pointerDown(sample(4, 4), pen);
    editor.pointerUp();
    const [element] = [...editor.scene];
    expect(element?.kind === "stroke" && element.points.length).toBe(2);
  });

  it("cancel leaves the scene untouched", () => {
    const editor = new Editor();
    editor.pointerDown(sample(0, 0), pen);
    editor.pointerMove([sample(10, 10)]);
    editor.cancel();
    editor.pointerUp();
    expect(editor.scene.size).toBe(0);
  });
});

describe("Editor undo/redo", () => {
  it("reverts and re-applies its own changes by id", () => {
    const changes: Change[] = [];
    const editor = new Editor({ onCommit: (c) => changes.push(c) });
    drawLine(editor, pen);
    drawLine(editor, pen);
    expect(editor.scene.size).toBe(2);

    expect(editor.undo(changes[1]!.id)).toBe(true);
    expect(editor.scene.size).toBe(1);
    expect(editor.undo(changes[0]!.id)).toBe(true);
    expect(editor.scene.size).toBe(0);
    expect(editor.redo(changes[0]!.id)).toBe(true);
    expect(editor.redo(changes[1]!.id)).toBe(true);
    expect([...editor.scene].map((e) => e.id)).toEqual(changes.map((c) => c.after[0]!.element.id));
  });

  it("ignores unknown change ids", () => {
    const editor = new Editor();
    expect(editor.undo("nope")).toBe(false);
    expect(editor.redo("nope")).toBe(false);
  });

  it("cancels a gesture in progress before undoing", () => {
    const changes: Change[] = [];
    const editor = new Editor({ onCommit: (c) => changes.push(c) });
    drawLine(editor, pen);
    editor.pointerDown(sample(0, 0), pen);
    editor.undo(changes[0]!.id);
    expect(editor.isActive).toBe(false);
    editor.pointerUp();
    expect(editor.scene.size).toBe(0);
  });
});

describe("Editor highlighter", () => {
  it("draws highlighter strokes with the highlighter width", () => {
    const editor = new Editor();
    editor.setToolState(withDefaults({ tool: "highlighter", color: "#FACC15" }));
    drawLine(editor, pen);
    const [element] = [...editor.scene];
    expect(element?.kind === "stroke" && element.tool).toBe("highlighter");
    expect(element?.style).toEqual({
      color: "#FACC15",
      width: DEFAULT_TOOL_STATE.widths.highlighter,
    });
  });

  it("laser and select do not draw strokes", () => {
    for (const tool of ["laser", "select"] as const) {
      const editor = new Editor();
      editor.setToolState(withDefaults({ tool }));
      drawLine(editor, pen);
      expect(editor.scene.size).toBe(0);
    }
  });
});

describe("Editor clear all", () => {
  it("removes everything as one undoable change", () => {
    const changes: Change[] = [];
    const editor = new Editor({ onCommit: (c) => changes.push(c) });
    drawLine(editor, pen);
    drawLine(editor, mouse);
    const before = [...editor.scene];
    const change = editor.clearAll()!;
    expect(editor.scene.size).toBe(0);
    editor.undo(change.id);
    expect([...editor.scene]).toEqual(before);
  });

  it("does nothing on an empty scene", () => {
    expect(new Editor().clearAll()).toBeNull();
  });
});

describe("Editor pen prediction", () => {
  it("shows predicted points live but never commits them", () => {
    const editor = new Editor();
    editor.pointerDown(sample(0, 0), pen);
    editor.pointerMove([sample(10, 0)]);
    editor.setPredicted([sample(15, 0), sample(20, 0)]);
    expect(editor.liveStroke?.points.map((p) => p.x)).toEqual([0, 10, 15, 20]);
    editor.pointerMove([sample(12, 0)]);
    editor.setPredicted([]);
    expect(editor.liveStroke?.points.map((p) => p.x)).toEqual([0, 10, 12]);
    editor.setPredicted([sample(30, 0)]);
    editor.pointerUp();
    const [element] = [...editor.scene];
    expect(element?.kind === "stroke" && element.points.map((p) => p.x)).toEqual([0, 10, 12]);
  });

  it("ignores predictions outside a stroke", () => {
    const editor = new Editor();
    editor.setPredicted([sample(5, 5)]);
    expect(editor.liveStroke).toBeNull();
  });
});
