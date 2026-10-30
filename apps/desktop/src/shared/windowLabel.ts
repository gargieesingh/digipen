/** Returns the monitor index encoded in an overlay window label ("overlay-1" → 1), or null. */
export function monitorIndexFromLabel(label: string): number | null {
  const match = /^overlay-(\d+)$/.exec(label);
  return match ? Number(match[1]) : null;
}
