import { pencilTrace } from "./pencil";
import { isClosedShape, shapeOutline } from "./shapes";
import { sketchLines } from "./sketch";
import type { ShapeElement } from "./types";

/** Pure geometry in logical pixels. No canvas, window or host state. */
export function shapePlan(element: ShapeElement) {
  const { shape, from, to, style } = element;
  const points = shapeOutline(shape, from, to, style.width);
  const closed = isClosedShape(shape);
  const trace = pencilTrace(points, closed, style.width);
  const marks = closed && element.sketch ? sketchLines(trace, style.width) : [];
  return { closed, trace, marks };
}
