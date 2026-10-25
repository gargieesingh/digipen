import type { EraserMode } from "@digipen/ink-engine";
import { Eraser, Scissors } from "lucide-react";
import { MenuItem, SectionTitle } from "./controls";

const ICON = { size: 16, strokeWidth: 1.75 } as const;

/** Choice between cutting strokes apart and removing whole strokes. */
export function EraserPanel({
  mode,
  onPick,
}: {
  mode: EraserMode;
  onPick: (mode: EraserMode) => void;
}) {
  return (
    <div>
      <SectionTitle>Eraser</SectionTitle>
      <div className="grid grid-cols-2 gap-1">
        <MenuItem
          label="Partial eraser"
          icon={<Scissors {...ICON} />}
          active={mode === "partial"}
          onClick={() => onPick("partial")}
        />
        <MenuItem
          label="Stroke eraser"
          icon={<Eraser {...ICON} />}
          active={mode === "stroke"}
          onClick={() => onPick("stroke")}
        />
      </div>
    </div>
  );
}
