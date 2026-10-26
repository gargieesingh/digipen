import type { ToolState } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { InkController } from "./InkController";

interface InkSurfaceProps {
  toolState: ToolState;
  /** True in draw mode; pointer input is ignored otherwise. */
  drawing: boolean;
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
      }),
  );

  useEffect(() => {
    if (!committedRef.current || !liveRef.current) return;
    return controller.attach(committedRef.current, liveRef.current);
  }, [controller]);

  useEffect(() => controller.setToolState(toolState), [controller, toolState]);
  useEffect(() => controller.setDrawing(drawing), [controller, drawing]);

  return (
    <>
      <canvas ref={committedRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas
        ref={liveRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: "none", cursor: drawing ? "crosshair" : "default" }}
        onPointerDown={(e) => controller.pointerDown(e.nativeEvent, e.currentTarget)}
        onPointerMove={(e) => controller.pointerMove(e.nativeEvent)}
        onPointerUp={() => controller.pointerUp()}
        onPointerCancel={() => controller.pointerUp()}
        onContextMenu={(e) => e.preventDefault()}
      />
    </>
  );
}
