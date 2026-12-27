import { WIDTH_PRESETS, widthToolFor, type ToolState } from "./toolState";

export const INK_COLORS = ["#ef4444", "#3b82f6", "#facc15", "#ffffff", "#171717", "#22c55e"];

export function nextInkColor(current: string) {
  return INK_COLORS[(INK_COLORS.indexOf(current.toLowerCase()) + 1) % INK_COLORS.length]!;
}

export function nextInkWidth(state: ToolState): ToolState {
  const key = widthToolFor(state.tool);
  if (!key) return state;
  const sizes = WIDTH_PRESETS[key];
  const next = sizes[(sizes.indexOf(state.widths[key]) + 1) % sizes.length]!;
  return { ...state, widths: { ...state.widths, [key]: next } };
}
