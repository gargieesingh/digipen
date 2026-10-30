import { getCurrentWindow } from "@tauri-apps/api/window";
import { monitorIndexFromLabel } from "../shared/windowLabel";

const monitorIndex = monitorIndexFromLabel(getCurrentWindow().label);

/** Full-screen transparent drawing surface for one monitor. */
export function OverlayApp() {
  return (
    <div className="h-full w-full">
      <CoverageOutline monitorNumber={(monitorIndex ?? 0) + 1} />
    </div>
  );
}

/**
 * Temporary test aid: outlines the overlay's edges so you can check that it covers the
 * whole monitor. Removed once drawing works.
 */
function CoverageOutline({ monitorNumber }: { monitorNumber: number }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 border-4 border-dashed border-blue-500/70" />
      <div className="pointer-events-none absolute top-3 left-3 rounded bg-blue-600 px-2 py-1 font-sans text-sm text-white">
        DigiPen overlay · Monitor {monitorNumber}
      </div>
    </>
  );
}
