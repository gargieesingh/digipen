import type { Element } from "./types";

/** All finished elements on one monitor. `order` is the z-order (last = on top). */
export class Scene {
  private readonly elements = new Map<string, Element>();
  private order: string[] = [];

  get size(): number {
    return this.order.length;
  }

  get(id: string): Element | undefined {
    return this.elements.get(id);
  }

  has(id: string): boolean {
    return this.elements.has(id);
  }

  /** Inserts an element at `index` in z-order (default: on top). */
  add(element: Element, index = this.order.length): void {
    if (this.elements.has(element.id)) {
      throw new Error(`Element ${element.id} is already in the scene`);
    }
    this.elements.set(element.id, element);
    this.order.splice(index, 0, element.id);
  }

  /** Replaces an existing element, keeping its z-order position. */
  replace(element: Element): void {
    if (!this.elements.has(element.id)) {
      throw new Error(`Element ${element.id} is not in the scene`);
    }
    this.elements.set(element.id, element);
  }

  /** Removes an element and returns its former z-order index, or -1 if absent. */
  remove(id: string): number {
    const index = this.order.indexOf(id);
    if (index === -1) return -1;
    this.order.splice(index, 1);
    this.elements.delete(id);
    return index;
  }

  /** Element ids bottom to top (a copy). */
  ids(): string[] {
    return [...this.order];
  }

  indexOf(id: string): number {
    return this.order.indexOf(id);
  }

  clear(): void {
    this.elements.clear();
    this.order = [];
  }

  /** Elements bottom to top. */
  *[Symbol.iterator](): IterableIterator<Element> {
    for (const id of this.order) {
      const element = this.elements.get(id);
      if (element) yield element;
    }
  }
}
