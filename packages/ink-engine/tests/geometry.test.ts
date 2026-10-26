import { describe, expect, it } from "vitest";
import {
  bboxIntersects,
  bboxOfPoints,
  distanceBetweenSegments,
  distanceToPolyline,
  distanceToSegment,
  pointInPolygon,
  segmentsIntersect,
} from "../src";

describe("geometry", () => {
  it("computes padded bounding boxes", () => {
    expect(
      bboxOfPoints(
        [
          { x: 1, y: 2 },
          { x: 5, y: -3 },
        ],
        1,
      ),
    ).toEqual({
      minX: 0,
      minY: -4,
      maxX: 6,
      maxY: 3,
    });
  });

  it("measures distance to segments and polylines", () => {
    expect(distanceToSegment({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(distanceToPolyline({ x: 12, y: 5 }, line)).toBe(2);
  });

  it("detects crossing segments", () => {
    const a1 = { x: 0, y: 0 };
    const a2 = { x: 10, y: 10 };
    expect(segmentsIntersect(a1, a2, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(true);
    expect(distanceBetweenSegments(a1, a2, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(0);
    expect(distanceBetweenSegments(a1, { x: 10, y: 0 }, { x: 0, y: 3 }, { x: 10, y: 3 })).toBe(3);
  });

  it("tests points inside polygons", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
  });

  it("checks bounding box overlap", () => {
    const a = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    expect(bboxIntersects(a, { minX: 5, minY: 5, maxX: 20, maxY: 20 })).toBe(true);
    expect(bboxIntersects(a, { minX: 11, minY: 0, maxX: 20, maxY: 10 })).toBe(false);
  });
});
