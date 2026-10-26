import { getCurrentWindow } from "@tauri-apps/api/window";
import { useMode, type Mode } from "../shared/mode";
import { useToolState } from "../shared/toolState";
import { monitorIndexFromLabel } from "../shared/windowLabel";
import { InkSurface } from "./InkSurface";

const monitorIndex = monitorIndexFromLabel(getCurrentWindow().label);

/** Full-screen transparent drawing surface for one monitor. */
export function OverlayApp() {
  const mode = useMode();
  const [toolState] = useToolState();
  return (
    <div className="h-full w-full">
      <InkSurface toolState={toolState} drawing={mode === "draw"} />
      <CoverageOutline monitorNumber={(monitorIndex ?? 0) + 1} mode={mode} />
    </div>
  );
}

/**
 * Temporary test aid: outlines the overlay's edges and shows the current mode, so you can
 * check that it covers the whole monitor and that hotkeys switch modes. Removed once the
 * toolbar and drawing work.
 */
function CoverageOutline({ monitorNumber, mode }: { monitorNumber: number; mode: Mode }) {
  const drawing = mode === "draw";
  return (
    <>
      <div
        className={`pointer-events-none absolute inset-0 border-4 ${
          drawing ? "border-solid border-green-500/80" : "border-dashed border-blue-500/70"
        }`}
      />
      <div
        className={`pointer-events-none absolute top-3 left-3 rounded px-2 py-1 font-sans text-sm text-white ${
          drawing ? "bg-green-600" : "bg-blue-600"
        }`}
      >
        DigiPen overlay · Monitor {monitorNumber} ·{" "}
        {drawing ? "Draw mode (Esc to exit)" : "Pass-through (Ctrl+Shift+D to draw)"}
      </div>
    </>
  );
}
