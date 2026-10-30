import { describe, expect, it } from "vitest";
import { monitorIndexFromLabel } from "./windowLabel";

describe("monitorIndexFromLabel", () => {
  it("reads the index from overlay labels", () => {
    expect(monitorIndexFromLabel("overlay-0")).toBe(0);
    expect(monitorIndexFromLabel("overlay-12")).toBe(12);
  });

  it("returns null for other windows", () => {
    expect(monitorIndexFromLabel("toolbar")).toBeNull();
    expect(monitorIndexFromLabel("overlay-")).toBeNull();
  });
});
