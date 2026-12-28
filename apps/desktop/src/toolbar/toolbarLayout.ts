export type Point = { x: number; y: number };
type Size = { width: number; height: number };
const margin = 8;
const gap = 6;

/** Keep a dragged control accessible after scaling, restoring or changing display. */
function fit(view: Size, size: Size, center: Point, maxScale = 1) {
  const scale = Math.min(
    maxScale,
    Math.max(1, view.width - 2 * margin) / size.width,
    Math.max(1, view.height - 2 * margin) / size.height,
  );
  const width = size.width * scale,
    height = size.height * scale;
  const left = Math.max(margin, Math.min(center.x - width / 2, view.width - margin - width));
  const top = Math.max(margin, Math.min(center.y - height / 2, view.height - margin - height));
  return { left, top, width, height, scale };
}

export function placeBar(
  view: Size,
  size: Size,
  vertical: boolean,
  center: Point | null,
  compact?: Size,
) {
  const full = fit(
    view,
    size,
    center ?? (vertical ? { x: view.width, y: view.height / 2 } : { x: view.width / 2, y: 0 }),
  );
  // Anchor to the visible leading corner, even when the full bar was clamped.
  if (!compact) return full;
  return fit(view, compact, { x: full.left + compact.width / 2, y: full.top + compact.height / 2 });
}

/** Choose the roomier side, then clamp along the bar to keep menus near their trigger. */
export function placePopup(
  view: Size,
  size: Size,
  vertical: boolean,
  bar: ReturnType<typeof placeBar>,
  anchor: Point,
) {
  const start = vertical ? bar.left : bar.top;
  const end = start + (vertical ? bar.width : bar.height);
  const after = (vertical ? view.width : view.height) - end;
  const room = Math.max(1, Math.max(start, after) - gap - margin);
  const scale = Math.min(
    1,
    room / (vertical ? size.width : size.height),
    Math.max(1, view.width - 2 * margin) / size.width,
    Math.max(1, view.height - 2 * margin) / size.height,
  );
  const offset = gap + (scale * (vertical ? size.width : size.height)) / 2;
  const cross = after >= start ? end + offset : start - offset;
  return fit(view, size, vertical ? { x: cross, y: anchor.y } : { x: anchor.x, y: cross }, scale);
}
