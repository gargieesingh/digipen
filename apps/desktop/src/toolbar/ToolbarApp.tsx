import { widthToolFor, type ToolName, type WidthTool } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Highlighter,
  MousePointer2,
  PenLine,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { undo, useHistoryState } from "../shared/history";
import { useMode } from "../shared/mode";
import { deleteSelection, useSelectionActive } from "../shared/selection";
import { useToolState } from "../shared/toolState";
import { ShapesPanel } from "./ShapesPanel";
import { PAINT_COLORS, QUICK_COLORS, sameColor } from "./colors";
import { ColorSwatch, Divider, ToolButton } from "./controls";

const WIDTHS: Record<WidthTool, readonly number[]> = {
  pen: [1, 2, 4, 8, 12],
  highlighter: [6, 12, 20, 32, 48],
  eraser: [4, 10, 24, 48, 72],
  shape: [1, 2, 4, 8, 12],
  text: [10, 16, 24, 36, 48],
};

const TOOLBAR_COLORS = [...QUICK_COLORS, ...PAINT_COLORS].filter(
  (color, index, colors) => colors.findIndex((c) => sameColor(c.value, color.value)) === index,
);

/** Closes the overlays and toolbar; DigiPen keeps running in the tray. */
function closeDigiPen() {
  void invoke("close_digipen");
}

/** Size the native window and protect only the visible bar and open panel. */
function useFitWindow(
  content: React.RefObject<HTMLDivElement | null>,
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
      if (viewportWidth <= 0 || element.offsetWidth <= 0) return;
      // The native WebView can briefly reopen narrower than the toolbar. Keep all controls
      // in view even during DPI transitions; full size is restored as soon as it fits.
      const scale = Math.min(1, Math.floor((viewportWidth / element.offsetWidth) * 1000) / 1000);
      const zoom = String(scale);
      if (element.style.zoom !== zoom) element.style.setProperty("zoom", zoom);
      const height = Math.ceil(element.getBoundingClientRect().height);
      const rects = Array.from(element.querySelectorAll("[data-toolbar-hit-area]"), (area) => {
        const rect = area.getBoundingClientRect();
        return {
          left: Math.floor(rect.left) - 4,
          top: Math.floor(rect.top) - 4,
          right: Math.ceil(rect.right) + 4,
          bottom: Math.ceil(rect.bottom) + 4,
        };
      });
      const geometry = JSON.stringify({ height, viewportWidth, rects });
      if (geometry !== last) {
        last = geometry;
        void invoke("resize_toolbar", { height, viewportWidth, rects });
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
  }, [content, shapesOpen, hasSelection, mode]);
}

/** Horizontal toolbar shown at the top of the active monitor in draw mode. */
export function ToolbarApp() {
  const mode = useMode();
  const [state, update] = useToolState();
  const history = useHistoryState();
  const hasSelection = useSelectionActive();
  const [shapesOpen, setShapesOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const colorsRef = useRef<HTMLDivElement>(null);
  useFitWindow(contentRef, shapesOpen, hasSelection, mode);
  const widthTool = widthToolFor(state.tool) ?? "pen";

  // Panels close whenever the mode changes (the toolbar hides or reappears).
  const [panelMode, setPanelMode] = useState(mode);
  if (panelMode !== mode) {
    setPanelMode(mode);
    setShapesOpen(false);
  }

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
      className={`flex h-full w-full items-start justify-center transition-opacity duration-150 ease-out ${
        mode === "draw" ? "opacity-100" : "opacity-0"
      }`}
      onPointerDown={(e) => {
        // A click on the empty area around the bar closes any open panel.
        if (e.target === e.currentTarget) setShapesOpen(false);
      }}
    >
      <div ref={contentRef} className="flex w-max shrink-0 flex-col items-center px-2 pt-2 pb-2">
        <div
          data-toolbar-hit-area
          className="flex h-11 items-center gap-0.5 rounded-xl border border-neutral-200 bg-white px-1.5 text-neutral-700 shadow-[0_2px_10px_rgba(0,0,0,0.12)]"
        >
          <div role="group" aria-label="Tool size" className="flex shrink-0 gap-0.5">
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
                className={`flex h-8 w-5 items-center justify-center rounded-md ${
                  state.widths[widthTool] === width
                    ? "bg-blue-50 ring-1 ring-blue-200"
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
          <Divider />
          <ToolButton
            label="Highlighter"
            active={state.tool === "highlighter"}
            onClick={() => selectTool("highlighter")}
          >
            <Highlighter size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label="Pen" active={state.tool === "pen"} onClick={() => selectTool("pen")}>
            <PenLine size={18} strokeWidth={1.75} />
          </ToolButton>

          <Divider />

          <ToolButton
            label="Previous colors"
            onClick={() => colorsRef.current?.scrollBy({ left: -90, behavior: "smooth" })}
          >
            <ChevronLeft size={14} />
          </ToolButton>
          <div
            ref={colorsRef}
            role="group"
            aria-label="Drawing colors: swipe left or right"
            className="flex w-[120px] shrink-0 gap-0.5 overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {TOOLBAR_COLORS.map((c) => (
              <ColorSwatch
                key={c.value}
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
          <ToolButton
            label="Next colors"
            onClick={() => colorsRef.current?.scrollBy({ left: 90, behavior: "smooth" })}
          >
            <ChevronRight size={14} />
          </ToolButton>

          <Divider />

          <ToolButton
            label="Text"
            active={state.tool === "text"}
            onClick={() => selectTool("text")}
          >
            <Type size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton
            label="Select"
            active={state.tool === "select"}
            onClick={() => selectTool("select")}
          >
            <MousePointer2 size={18} strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label="Shapes" active={state.tool === "shape"} onClick={toggleShapes}>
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
            label="Stroke eraser"
            active={state.tool === "eraser"}
            onClick={() => {
              update({ tool: "eraser", eraserMode: "stroke" });
              setShapesOpen(false);
            }}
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
          <ToolButton label="Clear all" onClick={() => void invoke("clear_all_ink")}>
            <Trash2 size={18} strokeWidth={1.75} />
          </ToolButton>

          <Divider />

          <ToolButton label="Close DigiPen" onClick={closeDigiPen}>
            <X size={18} strokeWidth={1.75} />
          </ToolButton>
        </div>

        {shapesOpen && (
          <div
            data-toolbar-hit-area
            className="mt-1.5 w-fit rounded-xl border border-neutral-200 bg-white px-2 py-1 text-sm text-neutral-700 shadow-[0_2px_10px_rgba(0,0,0,0.12)]"
          >
            <ShapesPanel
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
