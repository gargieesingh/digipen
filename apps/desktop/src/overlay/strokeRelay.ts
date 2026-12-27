import { newId, type PointerInfo, type PointerSample, type ToolName } from "@digipen/ink-engine";
import { crossesToolbar, type PixelRect } from "./toolbarProtection";

export interface Screen {
  position: { x: number; y: number };
  size: { width: number; height: number };
}

export interface Segment {
  group: string;
  tool: ToolName;
  info: PointerInfo;
  start: boolean;
  points: PointerSample[];
  end: boolean;
}

type Send = (label: string, segment: Segment) => Promise<void>;

// The original WebView owns pointer capture until lift. Send only to displays
// actually intersected. Transport physical pixels relative to the receiving
// window so that negative origins and differing DPI do not move the seam.
export class StrokeRelay {
  private active?: {
    tool: ToolName;
    info: PointerInfo;
    from: Screen;
    group: string;
    targets: Set<number>;
  };
  private deliveries = Promise.resolve();

  constructor(
    private send: Send,
    private screens: Screen[],
    private origin: number,
  ) {}

  begin(tool: ToolName, info: PointerInfo) {
    const from = this.screens[this.origin];
    if (
      !from ||
      this.screens.length < 2 ||
      !["pen", "highlighter", "laser", "eraser"].includes(tool)
    )
      return;
    this.active = { tool, info, from, group: newId(), targets: new Set() };
  }

  move(previous: PointerSample, batch: PointerSample[], scale: number) {
    const stroke = this.active;
    if (!stroke || !batch.length) return;
    this.screens.forEach((to, index) => {
      if (index === this.origin) return;
      const dx = to.position.x - stroke.from.position.x;
      const dy = to.position.y - stroke.from.position.y;
      const start = !stroke.targets.has(index);
      let points = batch;
      if (start) {
        const rect: PixelRect = [dx, dy, dx + to.size.width - 0.01, dy + to.size.height - 0.01];
        const hit = batch.findIndex((p, i) =>
          crossesToolbar(batch[i - 1] ?? previous, p, [rect], scale),
        );
        if (hit === -1) return;
        points = [batch[hit - 1] ?? previous, ...batch.slice(hit)];
        stroke.targets.add(index);
      }
      const physical = points.map((p) => ({ ...p, x: p.x * scale - dx, y: p.y * scale - dy }));
      this.deliver(index, start, physical, false);
    });
    return stroke.targets.size ? stroke.group : undefined;
  }

  finish() {
    this.active?.targets.forEach((index) => this.deliver(index, false, [], true));
    this.active = undefined;
    return this.deliveries;
  }

  private deliver(index: number, start: boolean, points: PointerSample[], end: boolean) {
    const { group, tool, info } = this.active!;
    // Never await IPC on the source input path or let the final lift overtake a batch.
    this.deliveries = this.deliveries
      .then(() => this.send(`overlay-${index}`, { group, tool, info, start, points, end }))
      .catch((error) => console.error("Unable to extend stroke", error));
  }
}

export function localSamples(segment: Segment, scale: number) {
  return segment.points.map((p) => ({ ...p, x: p.x / scale, y: p.y / scale }));
}
