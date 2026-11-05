import { useMode } from "../shared/mode";
import { useToolState } from "../shared/toolState";
import { InkSurface } from "./InkSurface";

/** Full-screen transparent drawing surface for one monitor. */
export function OverlayApp() {
  const mode = useMode();
  const [toolState] = useToolState();
  return (
    <div className="h-full w-full">
      <InkSurface toolState={toolState} drawing={mode === "draw"} />
    </div>
  );
}
