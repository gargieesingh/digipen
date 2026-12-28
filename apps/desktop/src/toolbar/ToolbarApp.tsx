import { widthToolFor, type ToolName, WIDTHS, TOOLBAR_COLORS } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { PanelRight, PanelTop, SquareMousePointer, X } from "lucide-react";
import {
  FaAngleLeft,
  FaAngleRight,
  FaEraser,
  FaHighlighter,
  FaPaintBrush,
  FaRegTrashAlt,
  FaUndoAlt,
} from "react-icons/fa";
import { FaFont } from "react-icons/fa6";
import { GiLaserburn } from "react-icons/gi";
import { useLayoutEffect, useRef, useState } from "react";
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

/** Size the native window and protect only the visible bar and open panel. */
function useFitWindow(
  content: React.RefObject<HTMLDivElement | null>,
  vertical: boolean,
  minimized: boolean,
  shapesOpen: boolean,
  hasSelection: boolean,
  mode: ReturnType<typeof useMode>,
) {
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    let last = "";
    const report = () => {
      const viewportWidth = window.innerWidth;
      const available = vertical ? window.innerHeight : viewportWidth;
      const length = vertical ? element.offsetHeight : element.offsetWidth;
      if (available <= 0 || length <= 0 || viewportWidth <= 0) return;
      // Fit along the dock edge, never along the dimension that grows for a popup.
      const scale = Math.min(1, Math.floor((available / length) * 1000) / 1000);
      element.style.setProperty("transform-origin", vertical ? "right center" : "center top");
      element.style.setProperty("transform", `scale(${scale})`);
      const bounds = element.getBoundingClientRect();
      const thickness = Math.ceil(vertical ? bounds.width : bounds.height);
      const rects = Array.from(element.querySelectorAll("[data-toolbar-hit-area]"), (area) => {
        const rect = area.getBoundingClientRect();
        return {
          left: Math.floor(rect.left) - 4,
          top: Math.floor(rect.top) - 4,
          right: Math.ceil(rect.right) + 4,
          bottom: Math.ceil(rect.bottom) + 4,
        };
      });
      const geometry = JSON.stringify({ vertical, minimized, thickness, viewportWidth, rects });
      if (geometry !== last) {
        last = geometry;
        void invoke("resize_toolbar", { vertical, minimized, thickness, viewportWidth, rects });
      }
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    window.addEventListener("resize", report);
    const frame = requestAnimationFrame(report);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", report);
      cancelAnimationFrame(frame);
    };
  }, [content, vertical, minimized, shapesOpen, hasSelection, mode]);
}

const DOCK_KEY = "digipen.toolbar.dock";
export function ToolbarApp() {
  const mode = useMode();
  const [state, update] = useToolState();
  const history = useHistoryState();
  const hasSelection = useSelectionActive();
  const [vertical, setVertical] = useState(() => localStorage.getItem(DOCK_KEY) === "right");
  const [minimized, setMinimized] = useState(false);
  const [shapesOpen, setShapesOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const colorsRef = useRef<HTMLDivElement>(null);
  useFitWindow(contentRef, vertical, minimized, shapesOpen, hasSelection, mode);
  const widthTool = widthToolFor(state.tool) ?? "pen";

  // Panels close whenever the mode changes (the toolbar hides or reappears).
  const [panelMode, setPanelMode] = useState(mode);
  if (panelMode !== mode) {
    setPanelMode(mode);
    setShapesOpen(false);
  }

  const toggleDock = () => {
    setShapesOpen(false);
    setVertical(!vertical);
    localStorage.setItem(DOCK_KEY, vertical ? "top" : "right");
  };
  const scrollColors = (delta: number) =>
    colorsRef.current?.scrollBy({
      left: vertical ? 0 : delta,
      top: vertical ? delta : 0,
      behavior: "smooth",
    });

  const toggleShapes = () => {
    if (state.tool === "shape") {
      setShapesOpen((open) => !open);
    } else {
      update({ tool: "shape" });
      setShapesOpen(true);
    }
  };
  const selectTool = (tool: ToolName) => {
    update({ tool });
    setShapesOpen(false);
  };

  return (
    <div
      className={`flex h-full w-full ${vertical ? "items-center justify-end" : "items-start justify-center"} transition-opacity duration-150 ease-out ${
        mode === "draw" ? "opacity-100" : "opacity-0"
      }`}
      onPointerDown={(e) => {
        // A click on the empty area around the bar closes any open panel.
        if (e.target === e.currentTarget) setShapesOpen(false);
      }}
    >
      <div
        ref={contentRef}
        className={`flex w-max shrink-0 items-center p-2 ${vertical ? "flex-row-reverse" : "flex-col"}`}
      >
        <div
          data-toolbar-hit-area
          className={`flex shrink-0 items-center gap-0.5 rounded-xl border border-neutral-400 bg-white text-neutral-950 shadow-[0_2px_10px_rgba(0,0,0,0.12)] ${minimized ? "size-11 justify-center" : vertical ? "w-11 flex-col py-1.5" : "h-11 px-1.5"}`}
        >
          {minimized ? (
            <ToolButton label="Restore toolbar" onClick={() => setMinimized(false)}>
              <span className="relative">
                <FaPaintBrush size={21} />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 -right-1 size-3 rounded-full border border-neutral-950"
                  style={{ backgroundColor: state.color }}
                />
              </span>
            </ToolButton>
          ) : (
            <>
              <div
                role="group"
                aria-label="Tool size"
                className={`flex shrink-0 gap-0.5 ${vertical ? "flex-col" : ""}`}
              >
                {WIDTHS[widthTool].map((width, index) => (
                  <button
                    key={width}
                    type="button"
                    title={`${width}px ${widthTool}`}
                    aria-label={`${widthTool} size ${width} pixels`}
                    aria-pressed={state.widths[widthTool] === width}
                    onClick={() => {
                      update({ tool: widthTool, widths: { [widthTool]: width } });
                      setShapesOpen(false);
                    }}
                    className={`flex ${vertical ? "h-5 w-8" : "h-8 w-5"} items-center justify-center rounded-md ${
                      state.widths[widthTool] === width
                        ? "bg-neutral-100 ring-1 ring-inset ring-neutral-500"
                        : "hover:bg-neutral-100"
                    }`}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: 3 + index * 3, height: 3 + index * 3 }}
                    />
                  </button>
                ))}
              </div>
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

              <ToolButton label="Previous colors" onClick={() => scrollColors(-90)}>
                <FaAngleLeft size={15} className={vertical ? "rotate-90" : ""} />
              </ToolButton>
              <div
                ref={colorsRef}
                role="group"
                aria-label="Drawing colors"
                className={`flex shrink-0 items-center gap-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${vertical ? "h-[120px] flex-col overflow-y-auto overscroll-y-contain touch-pan-y" : "w-[120px] overflow-x-auto overscroll-x-contain touch-pan-x"}`}
              >
                {TOOLBAR_COLORS.map((c) => (
                  <ColorSwatch
                    key={c.value}
                    vertical={vertical}
                    name={c.name}
                    value={c.value}
                    selected={sameColor(c.value, state.color)}
                    onClick={() => {
                      update({ color: c.value });
                      setShapesOpen(false);
                    }}
                  />
                ))}
              </div>
              <ToolButton label="Next colors" onClick={() => scrollColors(90)}>
                <FaAngleRight size={15} className={vertical ? "rotate-90" : ""} />
              </ToolButton>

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
              <ToolButton label="Shapes" active={state.tool === "shape"} onClick={toggleShapes}>
                <ShapeIcon shape={state.shape} />
              </ToolButton>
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
                  setShapesOpen(false);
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
                  setShapesOpen(false);
                  setMinimized(true);
                }}
              >
                <FaAngleLeft size={18} className={vertical ? "rotate-90" : ""} />
              </ToolButton>
              <ToolButton label="Close DigiPen" onClick={closeDigiPen}>
                <X size={19} strokeWidth={2.6} />
              </ToolButton>
            </>
          )}
        </div>

        {shapesOpen && (
          <div
            data-toolbar-hit-area
            className={`${vertical ? "mr-1.5" : "mt-1.5"} w-fit rounded-xl border border-neutral-400 bg-white px-2 py-1 text-sm text-neutral-950 shadow-[0_2px_10px_rgba(0,0,0,0.12)]`}
          >
            <ShapesPanel
              vertical={vertical}
              shape={state.shape}
              filled={state.filled}
              onToggleFill={() => update({ filled: !state.filled, sketch: false })}
              sketch={state.sketch}
              onToggleSketch={() => update({ sketch: !state.sketch, filled: false })}
              onPick={(shape) => {
                update({ shape });
                setShapesOpen(false);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
