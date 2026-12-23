/** A single input sample. `p` is pen pressure in the range 0..1. */
export interface Point {
  x: number;
  y: number;
  p: number;
  t: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Style {
  color: string;
  width: number;
}

interface BaseElement {
  id: string;
  style: Style;
  bbox: BBox;
}

export interface StrokeElement extends BaseElement {
  kind: "stroke";
  tool: "pen" | "highlighter";
  points: Point[];
  /** Smoothing used when the stroke was drawn, so later setting changes keep its look. */
  smoothing: "off" | "low" | "medium" | "high";
}

export type ShapeKind =
  | "rectangle"
  | "square"
  | "cloud"
  | "circle"
  | "triangle"
  | "diamond"
  | "line"
  | "arrow";

export interface ShapeElement extends BaseElement {
  kind: "shape";
  shape: ShapeKind;
  from: Vec2;
  to: Vec2;
  filled: boolean;
  /** A pencil-hatched interior instead of a solid fill. */
  sketch?: boolean;
  /** Closed shape IDs attached to an arrow's tail and head, if any. */
  startBinding?: string;
  endBinding?: string;
}

export interface TextElement extends BaseElement {
  kind: "text";
  text: string;
  at: Vec2;
  fontSize: number;
}

export type Element = StrokeElement | ShapeElement | TextElement;
