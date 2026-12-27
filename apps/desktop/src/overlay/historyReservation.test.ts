import { afterEach, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { InkController } from "./InkController";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function setup() {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal("requestAnimationFrame", () => 1);
  const ids: string[] = [];
  const controller = new InkController({ onCommit: (edit) => ids.push(edit.id) });
  const editor = controller.editor;
  editor.pointerDown(
    { x: 12, y: 34, pressure: 0.5, time: 0 },
    { pointerType: "pen", shift: false },
  );
  editor.pointerUp(1);
  return { controller, editor, id: ids[0]! };
}

it("waits for all overlays and ignores a duplicate history request", async () => {
  const { controller, editor, id } = setup();
  let confirm!: (ok: boolean) => void;
  const decision = new Promise<boolean>((resolve) => {
    confirm = resolve;
  });
  vi.mocked(invoke).mockReturnValueOnce(decision);
  const pending = controller.applyHistory(1, id, "undo");
  await controller.applyHistory(1, id, "undo");
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(editor.scene.size).toBe(1);
  confirm(true);
  await pending;
  expect(editor.scene.size).toBe(0);
});

it("leaves the scene unchanged on rejection and allows a fresh request", async () => {
  const { controller, editor, id } = setup();
  vi.mocked(invoke).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await controller.applyHistory(1, id, "undo");
  expect(editor.scene.size).toBe(1);
  await controller.applyHistory(2, id, "undo");
  expect(editor.scene.size).toBe(0);
});

it("reports missing records instead of confirming a partial group", async () => {
  const { controller, editor } = setup();
  vi.mocked(invoke).mockResolvedValueOnce(false);
  await controller.applyHistory(7, "missing", "undo");
  expect(invoke).toHaveBeenCalledWith("history_ready", {
    changeId: "missing",
    operation: 7,
    ready: false,
  });
  expect(editor.scene.size).toBe(1);
});
