import type { ShapeKind } from "./types";

/** Every tool the toolbar can select. */
export type ToolName = "pen" | "highlighter" | "eraser" | "laser" | "shape" | "select" | "text";

/** Tools that have their own width (and width presets). */
export type WidthTool = "pen" | "highlighter" | "eraser" | "shape" | "text";

export type EraserMode = "stroke" | "partial";

export type SmoothingLevel = "off" | "low" | "medium" | "high";

/**
 * The shared tool state. The Rust core keeps the current copy and broadcasts every change
 * to the toolbar and all overlays.
 */
export interface ToolState {
  tool: ToolName;
  shape: ShapeKind;
  color: string;
  filled: boolean;
  sketch: boolean;
  eraserMode: EraserMode;
  widths: Record<WidthTool, number>;
  pressureEnabled: boolean;
  smoothing: SmoothingLevel;
  inkVisible: boolean;
}

/** Three width presets per tool, in CSS pixels (font size for text). */
export const WIDTH_PRESETS: Record<WidthTool, readonly [number, number, number]> = {
  pen: [2, 4, 8],
  highlighter: [12, 20, 32],
  eraser: [10, 24, 48],
  shape: [2, 4, 8],
  text: [16, 24, 36],
};

/** Slider range per tool. */
export const WIDTH_RANGES: Record<WidthTool, { min: number; max: number }> = {
  pen: { min: 1, max: 24 },
  highlighter: { min: 6, max: 48 },
  eraser: { min: 4, max: 96 },
  shape: { min: 1, max: 24 },
  text: { min: 10, max: 72 },
};

export const DEFAULT_TOOL_STATE: ToolState = {
  tool: "pen",
  shape: "rectangle",
  color: "#EF4444",
  filled: false,
  sketch: false,
  eraserMode: "stroke",
  widths: {
    pen: WIDTH_PRESETS.pen[1],
    highlighter: WIDTH_PRESETS.highlighter[1],
    eraser: WIDTH_PRESETS.eraser[1],
    shape: WIDTH_PRESETS.shape[1],
    text: WIDTH_PRESETS.text[1],
  },
  pressureEnabled: true,
  smoothing: "low",
  inkVisible: true,
};

/** The width-control tool for the selected tool, or null when it has no width. */
export function widthToolFor(tool: ToolName): WidthTool | null {
  switch (tool) {
    case "pen":
    case "highlighter":
    case "eraser":
    case "shape":
    case "text":
      return tool;
    case "laser":
    case "select":
      return null;
  }
}

/**
 * Fills in anything missing from a (possibly partial or outdated) stored tool state with the
 * defaults, so callers always get a complete, valid state.
 */
export function withDefaults(partial: Partial<ToolState> | null | undefined): ToolState {
  const state = { ...DEFAULT_TOOL_STATE, ...(partial ?? {}) };
  state.widths = { ...DEFAULT_TOOL_STATE.widths, ...(partial?.widths ?? {}) };
  return state;
}
