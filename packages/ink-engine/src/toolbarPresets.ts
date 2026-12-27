import type { WidthTool } from "./toolState";

/** The five colors always visible on the toolbar (red, white, black, yellow, green). */
export const QUICK_COLORS = [
  { name: "Red", value: "#EF4444" },
  { name: "White", value: "#FFFFFF" },
  { name: "Black", value: "#111827" },
  { name: "Yellow", value: "#FACC15" },
  { name: "Green", value: "#22C55E" },
] as const;

/** The 20 colors of the Microsoft Paint palette, in Paint's order (two rows of ten). */
export const PAINT_COLORS = [
  { name: "Black", value: "#000000" },
  { name: "Gray-50%", value: "#7F7F7F" },
  { name: "Dark red", value: "#880015" },
  { name: "Red", value: "#ED1C24" },
  { name: "Orange", value: "#FF7F27" },
  { name: "Yellow", value: "#FFF200" },
  { name: "Green", value: "#22B14C" },
  { name: "Turquoise", value: "#00A2E8" },
  { name: "Indigo", value: "#3F48CC" },
  { name: "Purple", value: "#A349A4" },
  { name: "White", value: "#FFFFFF" },
  { name: "Gray-25%", value: "#C3C3C3" },
  { name: "Brown", value: "#B97A57" },
  { name: "Rose", value: "#FFAEC9" },
  { name: "Gold", value: "#FFC90E" },
  { name: "Light yellow", value: "#EFE4B0" },
  { name: "Lime", value: "#B5E61D" },
  { name: "Light turquoise", value: "#99D9EA" },
  { name: "Blue-gray", value: "#7092BE" },
  { name: "Lavender", value: "#C8BFE7" },
] as const;

export function sameColor(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

export function isQuickColor(color: string): boolean {
  return QUICK_COLORS.some((c) => sameColor(c.value, color));
}

export const WIDTHS: Record<WidthTool, readonly number[]> = {
  pen: [1, 2, 4, 8, 12],
  highlighter: [6, 12, 20, 32, 48],
  eraser: [4, 10, 24, 48, 72],
  shape: [1, 2, 4, 8, 12],
  text: [10, 16, 24, 36, 48],
};

export const TOOLBAR_COLORS = [...QUICK_COLORS, ...PAINT_COLORS].filter(
  (color, index, colors) => colors.findIndex((c) => sameColor(c.value, color.value)) === index,
);
