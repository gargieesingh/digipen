import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_STATE,
  WIDTH_PRESETS,
  WIDTH_RANGES,
  widthToolFor,
  withDefaults,
} from "../src";

describe("tool state", () => {
  it("fills missing fields and nested widths with defaults", () => {
    const state = withDefaults({ color: "#000000", widths: { pen: 6 } as never });
    expect(state.color).toBe("#000000");
    expect(state.widths.pen).toBe(6);
    expect(state.widths.highlighter).toBe(DEFAULT_TOOL_STATE.widths.highlighter);
    expect(state.tool).toBe("pen");
  });

  it("treats null as all defaults", () => {
    expect(withDefaults(null)).toEqual(DEFAULT_TOOL_STATE);
  });

  it("keeps every preset inside its slider range", () => {
    for (const [tool, presets] of Object.entries(WIDTH_PRESETS)) {
      const range = WIDTH_RANGES[tool as keyof typeof WIDTH_RANGES];
      for (const preset of presets) {
        expect(preset).toBeGreaterThanOrEqual(range.min);
        expect(preset).toBeLessThanOrEqual(range.max);
      }
    }
  });

  it("maps tools to their width control", () => {
    expect(widthToolFor("pen")).toBe("pen");
    expect(widthToolFor("laser")).toBeNull();
    expect(widthToolFor("select")).toBeNull();
  });
});
