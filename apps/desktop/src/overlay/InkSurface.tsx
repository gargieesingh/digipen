import type { ToolState } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HISTORY_APPLY_EVENT, pushHistory, type HistoryApply } from "../shared/history";
import { useEffect, useRef, useState } from "react";
import { InkController } from "./InkController";

interface InkSurfaceProps {
  toolState: ToolState;
  /** True in draw mode; pointer input is ignored otherwise. */
  drawing: boolean;
}

function cursorFor(drawing: boolean, toolState: ToolState): string {
  if (!drawing) return "default";
  // The eraser and laser draw their own pointer.
  if (toolState.tool === "eraser" || toolState.tool === "laser") return "none";
  return toolState.tool === "select" ? "default" : "crosshair";
}

/** The drawing surface for one monitor: committed ink below, live ink on top. */
export function InkSurface({ toolState, drawing }: InkSurfaceProps) {
  const committedRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  // One controller (and scene) for the whole lifetime of the overlay.
  const [controller] = useState(
    () =>
      new InkController({
        onStrokeActive: (active) => void invoke("set_stroke_active", { active }),
        onCommit: (change) => pushHistory(change.id),
        onSelectionActive: (active) => void invoke("set_selection_active", { active }),
      }),
  );

  useEffect(() => {
    if (!committedRef.current || !liveRef.current) return;
    return controller.attach(committedRef.current, liveRef.current);
  }, [controller]);

  useEffect(() => {
    // Only this overlay receives history events for its own changes.
    const unlisten = listen<HistoryApply>(HISTORY_APPLY_EVENT, (e) =>
      controller.applyHistory(e.payload.changeId, e.payload.direction),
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
      <canvas ref={committedRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas
        ref={liveRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: "none", cursor: cursorFor(drawing, toolState) }}
        onPointerDown={(e) => controller.pointerDown(e.nativeEvent, e.currentTarget)}
        onPointerMove={(e) => controller.pointerMove(e.nativeEvent)}
        onPointerUp={() => controller.pointerUp()}
        onPointerCancel={() => controller.pointerUp()}
        onPointerLeave={() => controller.pointerLeave()}
        onContextMenu={(e) => e.preventDefault()}
      />
    </>
  );
}
