import type { TextEditRequest, ToolState } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HISTORY_APPLY_EVENT, pushHistory, type HistoryApply } from "../shared/history";
import { updateToolState } from "../shared/toolState";
import { useEffect, useRef, useState } from "react";
import { InkController } from "./InkController";
import { TextEditor } from "./TextEditor";

interface InkSurfaceProps {
  toolState: ToolState;
  /** True in draw mode; pointer input is ignored otherwise. */
  drawing: boolean;
}

function cursorFor(drawing: boolean, toolState: ToolState): string {
  if (!drawing) return "default";
  // The eraser and laser draw their own pointer.
  if (toolState.tool === "eraser" || toolState.tool === "laser") return "none";
  if (toolState.tool === "text") return "text";
  return toolState.tool === "select" ? "default" : "crosshair";
}

/** The drawing surface for one monitor: committed ink below, live ink on top. */
export function InkSurface({ toolState, drawing }: InkSurfaceProps) {
  const committedRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const [textEdit, setTextEdit] = useState<TextEditRequest | null>(null);
  // One controller (and scene) for the whole lifetime of the overlay.
  const [controller] = useState(
    () =>
      new InkController({
        onStrokeActive: (active) => void invoke("set_stroke_active", { active }),
        onCommit: (change, group) => pushHistory(change.id, group),
        onRevealInk: () => updateToolState({ inkVisible: true }),
        onSelectionActive: (active) => void invoke("set_selection_active", { active }),
        onTextEdit: (request) => {
          // The overlay needs keyboard focus while text is typed.
          void invoke(request ? "begin_text_input" : "end_text_input");
          setTextEdit(request);
        },
      }),
  );

  useEffect(() => {
    if (!committedRef.current || !liveRef.current) return;
    return controller.attach(committedRef.current, liveRef.current);
  }, [controller]);

  useEffect(() => {
    // Only this overlay receives history events for its own changes.
    const unlisten = listen<HistoryApply>(HISTORY_APPLY_EVENT, (e) =>
      controller.applyHistory(e.payload.operation, e.payload.changeId, e.payload.direction),
    );
    return () => void unlisten.then((stop) => stop());
  }, [controller]);

  useEffect(() => {
    const unlisten = listen<{ group: string }>("clear-all", (e) =>
      controller.clearAll(e.payload.group),
    );
    return () => void unlisten.then((stop) => stop());
  }, [controller]);

  useEffect(() => {
    const unlisten = listen("delete-selection", () => controller.deleteSelection());
    return () => void unlisten.then((stop) => stop());
  }, [controller]);

  useEffect(() => {
    const unlisten = listen<boolean>("shift-changed", (e) =>
      controller.setExternalShift(e.payload),
    );
    return () => void unlisten.then((stop) => stop());
  }, [controller]);

  useEffect(() => controller.setToolState(toolState), [controller, toolState]);
  useEffect(() => controller.setDrawing(drawing), [controller, drawing]);

  return (
    <>
      <canvas
        ref={committedRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ visibility: toolState.inkVisible ? "visible" : "hidden" }}
      />
      <canvas
        ref={liveRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: "none", cursor: cursorFor(drawing, toolState) }}
        onPointerDown={(e) => controller.pointerDown(e.nativeEvent, e.currentTarget)}
        onPointerMove={(e) => controller.pointerMove(e.nativeEvent)}
        onPointerUp={(e) => controller.pointerUp(e.pointerId)}
        onPointerCancel={(e) => controller.pointerUp(e.pointerId)}
        onLostPointerCapture={(e) => controller.pointerUp(e.pointerId)}
        onPointerLeave={() => controller.pointerLeave()}
        onDoubleClick={(e) => controller.doubleClick(e.nativeEvent)}
        onContextMenu={(e) => e.preventDefault()}
      />
      {textEdit && (
        <TextEditor
          key={textEdit.id ?? `${textEdit.at.x},${textEdit.at.y}`}
          request={textEdit}
          onChange={(text) => controller.setEditingText(text)}
          onCommit={() => controller.commitText()}
        />
      )}
    </>
  );
}
