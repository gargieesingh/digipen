import type { BBox, TextElement, Vec2 } from "./types";

/** The single, simple font used for text. */
export const TEXT_FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
/** Line height as a multiple of the font size. */
export const TEXT_LINE_HEIGHT = 1.25;

/** Measures one line of text at a font size: its width in CSS pixels. */
export type MeasureLine = (line: string, fontSize: number) => number;

/** A rough measurement for environments without a canvas (tests). */
export const approximateMeasure: MeasureLine = (line, fontSize) => line.length * fontSize * 0.55;

export function textFont(fontSize: number): string {
  return `${fontSize}px ${TEXT_FONT}`;
}

export function textLines(text: string): string[] {
  return text.split("\n");
}

/** Bounding box of a block of text whose top-left corner is `at`. */
export function textBBox(text: string, at: Vec2, fontSize: number, measure: MeasureLine): BBox {
  const lines = textLines(text);
  const width = Math.max(fontSize * 0.3, ...lines.map((line) => measure(line, fontSize)));
  const height = lines.length * fontSize * TEXT_LINE_HEIGHT;
  return { minX: at.x, minY: at.y, maxX: at.x + width, maxY: at.y + height };
}

/** What the overlay's text box should show while text is being typed or edited. */
export interface TextEditRequest {
  /** The element being edited, or null for new text. */
  id: string | null;
  at: Vec2;
  fontSize: number;
  color: string;
  text: string;
}

export function isTextElement(element: { kind: string }): element is TextElement {
  return element.kind === "text";
}
