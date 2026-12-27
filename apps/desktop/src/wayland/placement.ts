/** Keep the editor inside the usable area, including after an output resize. */
export function placeField(
  at: { x: number; y: number },
  viewport: { width: number; height: number },
  field: { width: number; height: number },
) {
  const top = Math.min(92, Math.max(0, viewport.height - field.height));
  return {
    x: Math.max(0, Math.min(at.x, viewport.width - field.width)),
    y: Math.max(top, Math.min(at.y, viewport.height - field.height)),
  };
}
