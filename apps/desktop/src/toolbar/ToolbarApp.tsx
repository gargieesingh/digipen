import { widthToolFor, type ToolName, WIDTHS, TOOLBAR_COLORS } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { GripVertical, PanelRight, PanelTop, SquareMousePointer, X } from "lucide-react";
import {
  FaAngleLeft,
  FaEraser,
  FaHighlighter,
  FaPaintBrush,
  FaRegTrashAlt,
  FaUndoAlt,
} from "react-icons/fa";
import { FaFont } from "react-icons/fa6";
import { GiLaserburn } from "react-icons/gi";
import { useEffect, useRef, useState, type ReactNode } from "react";
import "./toolbar.css";
import { useToolbarLayout } from "./useToolbarLayout";
import { undo, useHistoryState } from "../shared/history";
import { useMode } from "../shared/mode";
import { deleteSelection, useSelectionActive } from "../shared/selection";
import { useToolState } from "../shared/toolState";
import { ShapeIcon, ShapesPanel } from "./ShapesPanel";
import { sameColor } from "./colors";
import { ColorSwatch, Divider, ToolButton } from "./controls";

/** Closes the overlays and toolbar; DigiPen keeps running in the tray. */
function closeDigiPen() {
  void invoke("close_digipen");
}

type Panel = "size" | "color" | "shapes";

function sizeDot(index: number) {
  const diameter = 4 + Math.max(index, 0) * 3;
  return <span className="rounded-full bg-current" style={{ width: diameter, height: diameter }} />;
}

const DOCK_KEY = "digipen.toolbar.dock";
export function ToolbarApp() {
  const mode = useMode();
  const [state, update] = useToolState();
  const history = useHistoryState();
  const hasSelection = useSelectionActive();
  const [vertical, setVertical] = useState(() => localStorage.getItem(DOCK_KEY) === "right");
  const [display, setDisplay] = useState<"expanded" | "closing" | "compact">("expanded");
  const minimized = display === "compact";
  const closing = display === "closing";
  const [open, setOpen] = useState<{ panel: Panel; pinned: boolean } | null>(null);
  const panel = open?.panel ?? null;
  const { bar, popup, grip } = useToolbarLayout(vertical, minimized, panel, mode, hasSelection);
  const timer = useRef<number | undefined>(undefined);
  const cancelClose = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const close = () => {
    cancelClose();
    setOpen(null);
  };
  const leave = () => {
    cancelClose();
    timer.current = window.setTimeout(
      () => setOpen((current) => (current?.pinned ? current : null)),
      150,
    );
  };
  const widthTool = widthToolFor(state.tool) ?? "pen";
  const widths = WIDTHS[widthTool];
  const width = state.widths[widthTool];
  const [panelMode, setPanelMode] = useState(mode);
  if (panelMode !== mode) {
    setPanelMode(mode);
    setOpen(null);
  }

  const toggleDock = () => {
    close();
    setVertical(!vertical);
    localStorage.setItem(DOCK_KEY, vertical ? "top" : "right");
  };
  const selectTool = (tool: ToolName) => {
    update({ tool });
    close();
  };

  function trigger(name: Panel, label: string, icon: ReactNode) {
    const expanded = panel === name;
    return (
      <button
        type="button"
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100 ${expanded || (name === "shapes" && state.tool === "shape") ? "bg-neutral-50 ring-1 ring-inset ring-neutral-950" : ""}`}
        title={label}
        aria-label={label}
        aria-expanded={expanded}
        onPointerEnter={(e) => {
          if (e.pointerType === "touch" || e.buttons) return;
          cancelClose();
          setOpen((current) =>
            current?.panel === name ? current : { panel: name, pinned: false },
          );
        }}
        onPointerLeave={leave}
        onClick={() => {
          cancelClose();
          if (name === "shapes") update({ tool: "shape" });
          setOpen(expanded && open?.pinned ? null : { panel: name, pinned: true });
        }}
      >
        {icon}
      </button>
    );
  }
  return (
    <div
      className={`h-full w-full transition-opacity duration-150 motion-reduce:transition-none ${mode === "draw" ? "opacity-100" : "opacity-0"}`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div ref={bar} className="absolute left-0 top-0 w-max origin-top-left">
        {!minimized && (
          <div className={closing ? "overflow-hidden rounded-xl pointer-events-none" : ""}>
            <div
              data-toolbar-hit-area
              onAnimationEnd={(e) => {
                if (closing && e.target === e.currentTarget) setDisplay("compact");
              }}
              onPointerDownCapture={(e) => {
                if (!(e.target as Element).closest("[aria-expanded]")) close();
              }}
              className={`flex shrink-0 items-center gap-0.5 rounded-xl border border-neutral-400 bg-white text-neutral-950 shadow-[0_2px_10px_rgba(0,0,0,0.12)] ${vertical ? "w-11 flex-col py-1.5" : "h-11 px-1.5"} ${closing ? (vertical ? "collapse-up" : "collapse-left") : ""}`}
            >
              <button
                type="button"
                aria-label="Move toolbar"
                title="Drag to move toolbar"
                {...grip}
                className={`flex touch-none shrink-0 cursor-grab items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 active:cursor-grabbing ${vertical ? "h-6 w-8" : "h-8 w-6"}`}
              >
                <GripVertical size={17} className={vertical ? "rotate-90" : ""} />
              </button>
              {trigger("size", `Tool size (${width}px)`, sizeDot(widths.indexOf(width)))}
              <Divider vertical={vertical} />
              <ToolButton
                label="Highlighter"
                active={state.tool === "highlighter"}
                onClick={() => selectTool("highlighter")}
              >
                <FaHighlighter size={20} />
              </ToolButton>
              <ToolButton
                label="Pen"
                active={state.tool === "pen"}
                onClick={() => selectTool("pen")}
              >
                <FaPaintBrush size={20} />
              </ToolButton>

              <Divider vertical={vertical} />

              {trigger(
                "color",
                "Drawing color",
                <span
                  className="size-5 rounded-md border border-neutral-950"
                  style={{ backgroundColor: state.color }}
                />,
              )}
              <Divider vertical={vertical} />

              <ToolButton
                label="Text"
                active={state.tool === "text"}
                onClick={() => selectTool("text")}
              >
                <FaFont size={18} />
              </ToolButton>
              <ToolButton
                label="Select"
                active={state.tool === "select"}
                onClick={() => selectTool("select")}
              >
                <SquareMousePointer size={21} strokeWidth={2.5} />
              </ToolButton>
              {trigger("shapes", "Shapes", <ShapeIcon shape={state.shape} />)}
              <ToolButton
                label="Laser pointer"
                active={state.tool === "laser"}
                onClick={() => selectTool("laser")}
              >
                <GiLaserburn size={22} />
              </ToolButton>
              <ToolButton
                label="Stroke eraser"
                active={state.tool === "eraser"}
                onClick={() => {
                  update({ tool: "eraser", eraserMode: "stroke" });
                  close();
                }}
              >
                <FaEraser size={21} />
              </ToolButton>

              <Divider vertical={vertical} />

              {hasSelection && (
                <ToolButton label="Delete selection" onClick={deleteSelection}>
                  <FaRegTrashAlt size={17} />
                </ToolButton>
              )}
              <ToolButton label="Undo" disabled={!history.canUndo} onClick={undo}>
                <FaUndoAlt size={16} />
              </ToolButton>
              <ToolButton label="Clear all" onClick={() => void invoke("clear_all_ink")}>
                <FaRegTrashAlt size={17} />
              </ToolButton>

              <Divider vertical={vertical} />

              <ToolButton label={vertical ? "Dock at top" : "Dock on right"} onClick={toggleDock}>
                {vertical ? (
                  <PanelTop size={18} strokeWidth={2.5} />
                ) : (
                  <PanelRight size={18} strokeWidth={2.5} />
                )}
              </ToolButton>
              <ToolButton
                label="Minimize toolbar"
                onClick={() => {
                  close();
                  setDisplay(
                    window.matchMedia("(prefers-reduced-motion: reduce)").matches
                      ? "compact"
                      : "closing",
                  );
                }}
              >
                <FaAngleLeft size={18} className={vertical ? "rotate-90" : ""} />
              </ToolButton>
              <ToolButton label="Close DigiPen" onClick={closeDigiPen}>
                <X size={19} strokeWidth={2.6} />
              </ToolButton>
            </div>
          </div>
        )}
        {(closing || minimized) && (
          <div
            data-toolbar-hit-area
            className={`flex size-11 items-center justify-center rounded-xl border border-neutral-400 bg-white text-neutral-950 shadow-[0_2px_10px_rgba(0,0,0,0.12)] ${closing ? "absolute left-0 top-0" : ""}`}
          >
            <ToolButton label="Restore toolbar" onClick={() => setDisplay("expanded")}>
              <span className="relative">
                <FaPaintBrush size={21} />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 -right-1 size-3 rounded-full border border-neutral-950"
                  style={{ backgroundColor: state.color }}
                />
              </span>
            </ToolButton>
          </div>
        )}
      </div>
      {panel && (
        <div
          ref={popup}
          className="absolute left-0 top-0 w-max origin-top-left"
          onPointerEnter={cancelClose}
          onPointerLeave={leave}
        >
          <div
            data-toolbar-hit-area
            className="rounded-xl border border-neutral-400 bg-white p-1.5 text-sm text-neutral-950 shadow-[0_2px_10px_rgba(0,0,0,0.12)]"
          >
            {panel === "size" && (
              <div role="group" aria-label="Tool sizes" className="flex gap-0.5">
                {widths.map((value, i) => (
                  <ToolButton
                    key={value}
                    label={`${widthTool} size ${value} pixels`}
                    active={width === value}
                    onClick={() => {
                      update({ tool: widthTool, widths: { [widthTool]: value } });
                      close();
                    }}
                  >
                    {sizeDot(i)}
                  </ToolButton>
                ))}
              </div>
            )}
            {panel === "color" && (
              <div role="group" aria-label="Drawing colors" className="grid grid-cols-5 gap-0.5">
                {TOOLBAR_COLORS.map((c) => (
                  <ColorSwatch
                    key={c.value}
                    name={c.name}
                    value={c.value}
                    selected={sameColor(c.value, state.color)}
                    onClick={() => {
                      update({ color: c.value });
                      close();
                    }}
                  />
                ))}
              </div>
            )}
            {panel === "shapes" && (
              <ShapesPanel
                vertical={vertical}
                shape={state.shape}
                filled={state.filled}
                onToggleFill={() => update({ filled: !state.filled, sketch: false })}
                sketch={state.sketch}
                onToggleSketch={() => update({ sketch: !state.sketch, filled: false })}
                onPick={(shape) => {
                  update({ tool: "shape", shape });
                  close();
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
