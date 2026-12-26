import { expect, it } from "vitest";
import { crossesToolbar } from "./toolbarProtection";

it.each([1, 1.25, 1.5, 2])("protects both toolbar rows at %sx", (scale) => {
  const rows = [
    [100, 20, 800, 60],
    [300, 65, 600, 110],
  ] as const;
  const at = (x: number, y: number) => ({ x: x / scale, y: y / scale });
  for (const y of [40, 90]) {
    expect(crossesToolbar(at(0, y), at(900, y), rows, scale)).toBe(true);
  }
  expect(crossesToolbar(at(900, 120), at(0, 120), rows, scale)).toBe(false);
});
