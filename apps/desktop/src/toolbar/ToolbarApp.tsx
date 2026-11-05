import type { ToolName } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import {
  ChevronDown,
  Eraser,
  Menu,
  PenLine,
  Shapes,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { undo, useHistoryState } from "../shared/history";
import { useMode } from "../shared/mode";
import { deleteSelection, useSelectionActive } from "../shared/selection";
import { useToolState } from "../shared/toolState";
import { ColorsPanel } from "./ColorsPanel";
import { EraserPanel } from "./EraserPanel";
import { ShapesPanel } from "./ShapesPanel";
import { QUICK_COLORS, isQuickColor, sameColor } from "./colors";
import { ColorSwatch, Divider, Popover, ToolButton } from "./controls";
import { MenuPanel } from "./MenuPanel";

type Panel = "colors" | "shapes" | "eraser" | "menu";

/** Closes the overlays and toolbar; DigiPen keeps running in the tray. */
function closeDigiPen() {
  void invoke("close_digipen");
}

/** Tells the core how tall the toolbar window must be to fit the bar and any open panel. */
function useFitWindowHeight(content: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    let last = 0;
    const report = () => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (height !== last) {
        last = height;
        void invoke("resize_toolbar", { height });
      }
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [content]);
}

/** Horizontal toolbar shown at the top of the active monitor in draw mode. */
export function ToolbarApp() {
  const mode = useMode();
  const [state, update] = useToolState();
  const history = useHistoryState();
  const hasSelection = useSelectionActive();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const showNotice = (text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 1800);
  };

  const takeScreenshot = () => {
    setPanel(null);
    invoke("screenshot").then(
      () => showNotice("Screenshot copied to clipboard"),
      (error: unknown) => showNotice(`Screenshot failed: ${String(error)}`),
    );
  };
  const contentRef = useRef<HTMLDivElement>(null);
  useFitWindowHeight(contentRef);

  // Panels close whenever the mode changes (the toolbar hides or reappears).
  const [panelMode, setPanelMode] = useState(mode);
  if (panelMode !== mode) {
    setPanelMode(mode);
    setPanel(null);
  }

  const toggle = (next: Panel) => setPanel((current) => (current === next ? null : next));
  /** First click picks the tool and shows its options; later clicks toggle the options. */
  const toolWithOptions = (tool: ToolName, options: Panel) => {
    if (state.tool === tool) {
      toggle(options);
    } else {
      update({ tool });
      setPanel(options);
    }
  };
  const selectTool = (tool: ToolName) => {
    update({ tool });
    setPanel(null);
  };

  return (
    <div
      className={`flex h-full w-full items-start justify-center transition-opacity duration-150 ease-out ${
        mode === "draw" ? "opacity-100" : "opacity-0"
      }`}
      onPointerDown={(e) => {
        // A click on the empty area around the bar closes any open panel.
        if (e.target === e.currentTarget) setPanel(null);
      }}
    >
      <div ref={contentRef} className="flex flex-col items-stretch px-2 pt-2 pb-3">
        <div className="flex h-11 items-center gap-0.5 rounded-xl border border-neutral-200 bg-white px-1.5 text-neutral-700 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
          <ToolButton label="Pen" active={state.tool === "pen"} onClick={() => selectTool("pen")}>
            <PenLine size={18} strokeWidth={1.75} />
          </ToolButton>

          <Divider />

          {QUICK_COLORS.map((c) => (
            <ColorSwatch
              key={c.value}
              name={c.name}
              value={c.value}
              selected={sameColor(c.value, state.color)}
              onClick={() => {
                update({ color: c.value });
                setPanel(null);
              }}
            />
          ))}
          <ToolButton
            label="More colors"
            active={panel === "colors"}
            onClick={() => toggle("colors")}
          >
            {isQuickColor(state.color) ? (
              <ChevronDown size={16} strokeWidth={1.75} />
            ) : (
              <span
                className="h-[18px] w-[18px] rounded-full border border-neutral-300 ring-2 ring-blue-500 ring-offset-1"
                style={{ backgroundColor: state.color }}
              />
            )}
          </ToolButton>

          <Divider />

          <ToolButton
            label="Shapes"
            active={state.tool === "shape"}
            onClick={() => toolWithOptions("shape", "shapes")}
          >
            <Shapes size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label="Laser pointer"
            active={state.tool === "laser"}
            onClick={() => selectTool("laser")}
          >
            <Sparkles size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label="Eraser"
            active={state.tool === "eraser"}
            onClick={() => toolWithOptions("eraser", "eraser")}
          >
            <Eraser size={18} strokeWidth={1.75} />
          </ToolButton>

          <Divider />

          {hasSelection && (
            <ToolButton label="Delete selection" onClick={deleteSelection}>
              <Trash2 size={18} strokeWidth={1.75} />
            </ToolButton>
          )}
          <ToolButton label="Undo" disabled={!history.canUndo} onClick={undo}>
            <Undo2 size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label="Menu" active={panel === "menu"} onClick={() => toggle("menu")}>
            <Menu size={18} strokeWidth={1.75} />
          </ToolButton>

          <Divider />

          <ToolButton label="Close DigiPen" onClick={closeDigiPen}>
            <X size={18} strokeWidth={1.75} />
          </ToolButton>
        </div>

        {notice && (
          <div className="mt-1.5 self-center rounded-full bg-neutral-800 px-3 py-1 text-xs text-white shadow">
            {notice}
          </div>
        )}

        {panel === "colors" && (
          <Popover>
            <ColorsPanel
              color={state.color}
              onPick={(color, close) => {
                update({ color });
                if (close) setPanel(null);
              }}
            />
          </Popover>
        )}

        {panel === "shapes" && (
          <Popover>
            <ShapesPanel
              shape={state.shape}
              onPick={(shape) => {
                update({ shape });
                setPanel(null);
              }}
            />
          </Popover>
        )}

        {panel === "eraser" && (
          <Popover>
            <EraserPanel
              mode={state.eraserMode}
              onPick={(eraserMode) => {
                update({ eraserMode });
                setPanel(null);
              }}
            />
          </Popover>
        )}

        {panel === "menu" && (
          <Popover>
            <MenuPanel
              state={state}
              history={history}
              update={update}
              onScreenshot={takeScreenshot}
            />
          </Popover>
        )}
      </div>
    </div>
  );
}
