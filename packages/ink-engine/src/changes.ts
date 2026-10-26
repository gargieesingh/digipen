import type { Scene } from "./scene";
import type { Element } from "./types";

/** An element together with its z-order position. */
export interface Placed {
  element: Element;
  index: number;
}

/**
 * One undoable edit: the affected elements before and after it. Elements not listed are
 * untouched. Every edit (add, erase, move, recolor, clear…) is expressed this way.
 */
export interface Change {
  id: string;
  before: Placed[];
  after: Placed[];
}

function replaceSet(scene: Scene, remove: readonly Placed[], insert: readonly Placed[]): void {
  for (const { element } of remove) scene.remove(element.id);
  const sorted = [...insert].sort((a, b) => a.index - b.index);
  for (const { element, index } of sorted) {
    scene.add(element, Math.min(index, scene.size));
  }
}

/** Re-applies a change (redo). */
export function applyChange(scene: Scene, change: Change): void {
  replaceSet(scene, change.before, change.after);
}

/** Reverts a change (undo). */
export function revertChange(scene: Scene, change: Change): void {
  replaceSet(scene, change.after, change.before);
}

/**
 * Records an edit made directly on the scene so it can be turned into a `Change`.
 *
 * Call `touch(id)` before modifying or removing an element that existed when tracking
 * started, and `created(id)` after adding a new one.
 */
export class ChangeTracker {
  private readonly before = new Map<string, Placed>();
  private readonly createdIds = new Set<string>();
  /** Z-order when tracking started: `before` indices must refer to this original order. */
  private readonly initialIndex: Map<string, number>;

  constructor(private readonly scene: Scene) {
    this.initialIndex = new Map(scene.ids().map((id, index) => [id, index]));
  }

  touch(id: string): void {
    if (this.before.has(id) || this.createdIds.has(id)) return;
    const element = this.scene.get(id);
    const index = this.initialIndex.get(id);
    if (element && index !== undefined) this.before.set(id, { element, index });
  }

  created(id: string): void {
    this.createdIds.add(id);
  }

  /** The finished change, or null when nothing actually changed. */
  finish(id: string): Change | null {
    const after: Placed[] = [];
    const ids = new Set([...this.before.keys(), ...this.createdIds]);
    for (const elementId of ids) {
      const element = this.scene.get(elementId);
      if (element) after.push({ element, index: this.scene.indexOf(elementId) });
    }
    const before = [...this.before.values()];
    const unchanged =
      before.length === after.length &&
      before.every((b) => after.some((a) => a.element === b.element && a.index === b.index));
    if (unchanged) return null;
    return { id, before: before.sort((a, b) => a.index - b.index), after };
  }
}
