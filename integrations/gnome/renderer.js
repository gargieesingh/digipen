import Pango from "gi://Pango";
import PangoCairo from "gi://PangoCairo";
import Cairo from "cairo";
import {
  drawLaser,
  drawLaserDot,
  drawEraserCircle,
  drawSelection,
  drawShape,
  elementOutline,
  HIGHLIGHTER_OPACITY,
  strokeOutline,
  TEXT_LINE_HEIGHT,
  textLines,
} from "./ink.js";

function layoutFor(text, size) {
  const font = Pango.FontDescription.from_string("Sans");
  font.set_absolute_size(size * Pango.SCALE);
  const context = PangoCairo.FontMap.get_default().create_context();
  const layout = Pango.Layout.new(context);
  layout.set_font_description(font);
  layout.set_text(text, -1);
  return layout;
}

export function measureLine(line, size) {
  return layoutFor(line, size).get_pixel_size()[0];
}

function source(ctx, color, alpha) {
  if (color.startsWith("rgba(")) {
    const [r, g, b, a] = color.slice(5, -1).split(",").map(Number);
    ctx.setSourceRGBA(r / 255, g / 255, b / 255, a * alpha);
    return;
  }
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

// Only the path operations used by the shared ink painters. The engine owns
// contours, hatching, arrowheads and endpoints, including the live preview.
class CairoPaths {
  globalAlpha = 1;
  _stack = [];

  constructor(ctx) {
    this.ctx = ctx;
  }

  save() {
    this.ctx.save();
    this._stack.push(this.globalAlpha);
  }

  restore() {
    this.ctx.restore();
    this.globalAlpha = this._stack.pop();
  }

  set lineCap(value) {
    if (value === "round") this.ctx.setLineCap(Cairo.LineCap.ROUND);
  }

  set lineJoin(value) {
    if (value === "round") this.ctx.setLineJoin(Cairo.LineJoin.ROUND);
  }

  beginPath() {
    this.ctx.newPath();
  }

  moveTo(x, y) {
    this.ctx.moveTo(x, y);
    this.x = x;
    this.y = y;
  }

  lineTo(x, y) {
    this.ctx.lineTo(x, y);
    this.x = x;
    this.y = y;
  }

  quadraticCurveTo(cx, cy, x, y) {
    // Cairo accepts cubics. Convert the control point without changing the curve.
    this.ctx.curveTo(
      (this.x + 2 * cx) / 3,
      (this.y + 2 * cy) / 3,
      (x + 2 * cx) / 3,
      (y + 2 * cy) / 3,
      x,
      y,
    );
    this.x = x;
    this.y = y;
  }

  arc(x, y, radius, start, end) {
    this.ctx.arc(x, y, radius, start, end);
  }

  closePath() {
    this.ctx.closePath();
  }

  clip() {
    this.ctx.clip();
  }

  fill(rule) {
    source(this.ctx, this.fillStyle, this.globalAlpha);
    this.ctx.setFillRule(rule === "evenodd" ? Cairo.FillRule.EVEN_ODD : Cairo.FillRule.WINDING);
    this.ctx.fill();
  }

  setLineDash(pattern) {
    this.ctx.setDash(pattern, 0);
  }

  strokeRect(x, y, w, h) {
    this.beginPath();
    this.ctx.rectangle(x, y, w, h);
    this.stroke();
  }

  fillRect(x, y, w, h) {
    this.beginPath();
    this.ctx.rectangle(x, y, w, h);
    this.fill();
  }

  stroke() {
    // The laser painter strokes one path twice. Approximate its soft glow
    // with translucent rims so Shell doesn't have to blur a full monitor.
    if (this.shadowBlur) {
      for (const scale of [2, 1, 0.5]) {
        source(this.ctx, this.shadowColor, this.globalAlpha * 0.16);
        this.ctx.setLineWidth(this.lineWidth + scale * this.shadowBlur);
        this.ctx.strokePreserve();
      }
    }
    source(this.ctx, this.strokeStyle, this.globalAlpha);
    this.ctx.setLineWidth(this.lineWidth);
    if (this.shadowBlur) this.ctx.strokePreserve();
    else this.ctx.stroke();
  }
}

// Keep immutable geometry across repaints. A Cairo context belongs to one frame only.
export class InkRenderer {
  _paths = new WeakMap();

  _labels = new WeakMap();

  _label(ctx, item) {
    let lines = this._labels.get(item);
    if (!lines) {
      lines = textLines(item.text).map((line) => layoutFor(line, item.fontSize));
      this._labels.set(item, lines);
    }
    source(ctx, item.style.color, 1);
    const height = TEXT_LINE_HEIGHT * item.fontSize;
    for (const [i, layout] of lines.entries()) {
      const offset = (height - layout.get_pixel_size()[1]) / 2;
      ctx.moveTo(item.at.x, item.at.y + height * i + offset);
      PangoCairo.show_layout(ctx, layout);
    }
    ctx.newPath();
  }

  paint(ctx, editor, time, cursor, screen) {
    const paths = new CairoPaths(ctx);
    for (const item of editor.scene) {
      // Skip geometry on other outputs, leaving room for rough edges and arrowheads.
      const { minX, minY, maxX, maxY } = item.bbox;
      const pad = 32 + item.style.width * 4;
      if (
        maxX + pad < screen.x ||
        minX - pad > screen.x + screen.width ||
        maxY + pad < screen.y ||
        minY - pad > screen.y + screen.height
      )
        continue;
      if (item.kind === "stroke") {
        let outline = this._paths.get(item);
        if (!outline) {
          outline = elementOutline(item);
          this._paths.set(item, outline);
        }
        fillInk(ctx, outline, item.style.color, item.tool);
      } else if (item.kind === "shape") {
        drawShape(paths, item);
      } else if (item.kind === "text" && item.id !== editor.editingText?.id) {
        this._label(ctx, item);
      }
    }

    const shape = editor.liveShape;
    if (shape) drawShape(paths, shape);
    const live = editor.liveStroke;
    if (live) {
      const outline = strokeOutline(live.points, { ...live, complete: false });
      fillInk(ctx, outline, live.color, live.tool);
    }
    if (editor.laser.visible.length) drawLaser(paths, editor.laser, time);
    const box = editor.selectionBBox;
    if (box) drawSelection(paths, box);
    const state = editor.toolState;
    if (cursor && state.tool === "laser") drawLaserDot(paths, cursor.x, cursor.y);
    const ring = editor.liveEraser ?? (state.tool === "eraser" ? cursor : null);
    if (ring) drawEraserCircle(paths, ring.x, ring.y, state.widths.eraser / 2);
  }
}
