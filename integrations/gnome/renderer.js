import { elementOutline, HIGHLIGHTER_OPACITY, strokeOutline } from "./ink.js";

function source(ctx, color, alpha) {
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255);
  ctx.setSourceRGBA(...rgb, alpha);
}

function fillInk(ctx, outline, color, tool) {
  if (!outline.length) return;
  source(ctx, color, tool === "highlighter" ? HIGHLIGHTER_OPACITY : 1);
  ctx.moveTo(...outline[0]);
  for (const point of outline) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

// Keep immutable geometry across repaints. A Cairo context belongs to one frame only.
export class InkRenderer {
  _paths = new WeakMap();

  paint(ctx, editor, time) {
    for (const item of editor.scene) {
      if (item.kind === "stroke") {
        let outline = this._paths.get(item);
        if (!outline) {
          outline = elementOutline(item);
          this._paths.set(item, outline);
        }
        fillInk(ctx, outline, item.style.color, item.tool);
      }
    }

    const live = editor.liveStroke;
    if (live) {
      const outline = strokeOutline(live.points, { ...live, complete: false });
      fillInk(ctx, outline, live.color, live.tool);
    }
  }
}
