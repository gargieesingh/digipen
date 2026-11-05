import { widthToolFor, type ToolState } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import {
  Camera,
  Eye,
  EyeOff,
  Highlighter,
  MousePointer2,
  PaintBucket,
  Redo2,
  Trash,
  Type,
} from "lucide-react";
import type { HistoryState } from "../shared/history";
import { redo } from "../shared/history";
import type { ToolStatePatch } from "../shared/toolState";
import { MenuItem } from "./controls";
import { WidthControl } from "./WidthControl";

const ICON = { size: 16, strokeWidth: 1.75 } as const;

/** Everything that is not on the bar itself: more tools, actions and the width control. */
export function MenuPanel({
  state,
  history,
  update,
  onScreenshot,
}: {
  state: ToolState;
  history: HistoryState;
  update: (patch: ToolStatePatch) => void;
  onScreenshot: () => void;
}) {
  const widthTool = widthToolFor(state.tool);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-1">
        <MenuItem
          label="Highlighter"
          icon={<Highlighter {...ICON} />}
          active={state.tool === "highlighter"}
          onClick={() => update({ tool: "highlighter" })}
        />
        <MenuItem
          label="Text"
          icon={<Type {...ICON} />}
          active={state.tool === "text"}
          onClick={() => update({ tool: "text" })}
        />
        <MenuItem
          label="Select"
          icon={<MousePointer2 {...ICON} />}
          active={state.tool === "select"}
          onClick={() => update({ tool: "select" })}
        />
        <MenuItem
          label={state.filled ? "Filled shapes" : "Outline shapes"}
          icon={<PaintBucket {...ICON} />}
          active={state.filled}
          onClick={() => update({ filled: !state.filled })}
        />
        <MenuItem
          label="Redo"
          icon={<Redo2 {...ICON} />}
          disabled={!history.canRedo}
          onClick={redo}
        />
        <MenuItem label="Screenshot" icon={<Camera {...ICON} />} onClick={onScreenshot} />
        <MenuItem
          label={state.inkVisible ? "Hide ink" : "Show ink"}
          icon={state.inkVisible ? <EyeOff {...ICON} /> : <Eye {...ICON} />}
          onClick={() => update({ inkVisible: !state.inkVisible })}
        />
        <MenuItem
          label="Clear all"
          icon={<Trash {...ICON} />}
          onClick={() => void invoke("clear_all_ink")}
        />
      </div>
      <div className="border-t border-neutral-100 pt-3">
        {widthTool ? (
          <WidthControl
            tool={widthTool}
            width={state.widths[widthTool]}
            onChange={(width) => update({ widths: { [widthTool]: width } })}
          />
        ) : (
          <div className="text-neutral-500">This tool has no width.</div>
        )}
      </div>
    </div>
  );
}
