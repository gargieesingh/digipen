import { expect, it } from "vitest";
import { placeField } from "./placement";

it("keeps a large text editor inside a resized output", () => {
  const at = { x: 1900, y: 1050 };
  const field = { width: 375, height: 144 };
  expect(placeField(at, { width: 800, height: 600 }, field)).toEqual({ x: 425, y: 456 });
  expect(placeField(at, { width: 320, height: 200 }, field)).toEqual({ x: 0, y: 56 });
  expect(placeField({ x: -8, y: 5 }, { width: 800, height: 600 }, field)).toEqual({ x: 0, y: 92 });
});
