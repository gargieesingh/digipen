import { widthToolFor, type ToolState } from "@digipen/ink-engine";
import { Highlighter, MousePointer2, PaintBucket, Redo2, Type } from "lucide-react";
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
}: {
  state: ToolState;
  history: HistoryState;
  update: (patch: ToolStatePatch) => void;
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
