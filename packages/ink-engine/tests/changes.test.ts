import { describe, expect, it } from "vitest";
import { ChangeTracker, Scene, applyChange, revertChange, type Element } from "../src";

function stroke(id: string, color = "#000000"): Element {
  return {
    id,
    kind: "stroke",
    tool: "pen",
    smoothing: "low",
    style: { color, width: 4 },
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    points: [],
  };
}

const ids = (scene: Scene) => [...scene].map((e) => e.id);

describe("changes", () => {
  it("records additions and undoes/redoes them", () => {
    const scene = new Scene();
    scene.add(stroke("a"));
    const tracker = new ChangeTracker(scene);
    scene.add(stroke("b"));
    tracker.created("b");
    const change = tracker.finish("c1")!;

    revertChange(scene, change);
    expect(ids(scene)).toEqual(["a"]);
    applyChange(scene, change);
    expect(ids(scene)).toEqual(["a", "b"]);
  });

  it("restores removed elements at their original z-order", () => {
    const scene = new Scene();
    for (const id of ["a", "b", "c", "d"]) scene.add(stroke(id));
    const tracker = new ChangeTracker(scene);
    for (const id of ["b", "d"]) {
      tracker.touch(id);
      scene.remove(id);
    }
    const change = tracker.finish("c1")!;
    expect(ids(scene)).toEqual(["a", "c"]);
    revertChange(scene, change);
    expect(ids(scene)).toEqual(["a", "b", "c", "d"]);
    applyChange(scene, change);
    expect(ids(scene)).toEqual(["a", "c"]);
  });

  it("handles replacements (split or modified elements)", () => {
    const scene = new Scene();
    for (const id of ["a", "b", "c"]) scene.add(stroke(id));
    const tracker = new ChangeTracker(scene);
    // Recolor a, replace b with two pieces.
    tracker.touch("a");
    scene.replace(stroke("a", "#ff0000"));
    tracker.touch("b");
    const index = scene.remove("b");
    scene.add(stroke("b1"), index);
    scene.add(stroke("b2"), index + 1);
    tracker.created("b1");
    tracker.created("b2");
    const change = tracker.finish("c1")!;

    expect(ids(scene)).toEqual(["a", "b1", "b2", "c"]);
    revertChange(scene, change);
    expect(ids(scene)).toEqual(["a", "b", "c"]);
    expect(scene.get("a")!.style.color).toBe("#000000");
    applyChange(scene, change);
    expect(ids(scene)).toEqual(["a", "b1", "b2", "c"]);
    expect(scene.get("a")!.style.color).toBe("#ff0000");
  });

  it("returns null when nothing changed", () => {
    const scene = new Scene();
    scene.add(stroke("a"));
    const tracker = new ChangeTracker(scene);
    tracker.touch("a");
    expect(tracker.finish("c1")).toBeNull();
  });

  it("ignores elements created and removed within the same edit", () => {
    const scene = new Scene();
    const tracker = new ChangeTracker(scene);
    scene.add(stroke("tmp"));
    tracker.created("tmp");
    scene.remove("tmp");
    expect(tracker.finish("c1")).toBeNull();
  });
});

describe("changes (randomized)", () => {
  it("undo and redo always restore the exact before/after order", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    let next = 0;
    for (let round = 0; round < 300; round++) {
      const scene = new Scene();
      const count = Math.floor(random() * 8);
      for (let i = 0; i < count; i++) scene.add(stroke(`e${next++}`));
      const original = ids(scene);

      const tracker = new ChangeTracker(scene);
      const edits = 1 + Math.floor(random() * 5);
      for (let e = 0; e < edits; e++) {
        const current = ids(scene);
        const action = random();
        if (action < 0.35 && current.length > 0) {
          const id = current[Math.floor(random() * current.length)]!;
          tracker.touch(id);
          scene.remove(id);
        } else if (action < 0.7 && current.length > 0) {
          const id = current[Math.floor(random() * current.length)]!;
          tracker.touch(id);
          scene.replace(stroke(id, `#${Math.floor(random() * 999)}`));
        } else {
          const id = `e${next++}`;
          scene.add(stroke(id), Math.floor(random() * (current.length + 1)));
          tracker.created(id);
        }
      }
      const final = [...scene];
      const change = tracker.finish("c");
      if (!change) continue;

      revertChange(scene, change);
      expect(ids(scene)).toEqual(original);
      applyChange(scene, change);
      expect([...scene]).toEqual(final);
    }
  });
});
