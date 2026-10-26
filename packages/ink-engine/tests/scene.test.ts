import { describe, expect, it } from "vitest";
import { Scene, type Element } from "../src";

function stroke(id: string): Element {
  return {
    id,
    kind: "stroke",
    tool: "pen",
    style: { color: "#000000", width: 4 },
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    points: [],
    smoothing: "low",
  };
}

describe("Scene", () => {
  it("keeps elements in z-order", () => {
    const scene = new Scene();
    scene.add(stroke("a"));
    scene.add(stroke("b"));
    scene.add(stroke("c"), 0);
    expect([...scene].map((e) => e.id)).toEqual(["c", "a", "b"]);
  });

  it("returns the former index on remove so it can be restored", () => {
    const scene = new Scene();
    scene.add(stroke("a"));
    scene.add(stroke("b"));
    const index = scene.remove("a");
    expect(index).toBe(0);
    scene.add(stroke("a"), index);
    expect([...scene].map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("rejects duplicate ids", () => {
    const scene = new Scene();
    scene.add(stroke("a"));
    expect(() => scene.add(stroke("a"))).toThrow();
  });
});
