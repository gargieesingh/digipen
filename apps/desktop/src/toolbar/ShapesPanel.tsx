import type { ShapeKind } from "@digipen/ink-engine";
import {
  Circle,
  Cloud,
  Diamond,
  Minus,
  MoveUpRight,
  PaintBucket,
  Pencil,
  Square,
  Triangle,
  type LucideIcon,
} from "lucide-react";
import { Divider, ToolButton } from "./controls";

const SHAPES: { shape: ShapeKind; label: string; Icon: LucideIcon }[] = [
  { shape: "cloud", label: "Cloud", Icon: Cloud },
  { shape: "rectangle", label: "Square or rectangle (Shift for square)", Icon: Square },
  { shape: "circle", label: "Circle", Icon: Circle },
  { shape: "triangle", label: "Triangle", Icon: Triangle },
  { shape: "diamond", label: "Diamond", Icon: Diamond },
  { shape: "line", label: "Line", Icon: Minus },
  { shape: "arrow", label: "Arrow", Icon: MoveUpRight },
];

/** The shape to draw. Hold Shift for perfect squares and circles or 15° lines. */
export function ShapesPanel({
  vertical = false,
  shape,
  filled,
  onToggleFill,
  sketch,
  onToggleSketch,
  onPick,
}: {
  vertical?: boolean;
  shape: ShapeKind;
  filled: boolean;
  onToggleFill: () => void;
  sketch: boolean;
  onToggleSketch: () => void;
  onPick: (shape: ShapeKind) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Shapes"
      className={`flex items-center gap-0.5 ${vertical ? "flex-col" : ""}`}
    >
      <button
        type="button"
        aria-pressed={filled}
        onClick={onToggleFill}
        className={`flex h-8 w-[88px] shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm ${
          filled ? "bg-amber-500 text-neutral-900" : "bg-white hover:bg-neutral-100"
        }`}
      >
        <PaintBucket size={17} strokeWidth={1.75} />
        {filled ? "Fill" : "Outline"}
      </button>
      <button
        type="button"
        aria-pressed={sketch}
        onClick={onToggleSketch}
        className={`flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm ${
          sketch ? "bg-amber-500 text-neutral-900" : "bg-white hover:bg-neutral-100"
        }`}
      >
        <Pencil size={17} strokeWidth={1.75} />
        Sketch
      </button>
      <Divider vertical={vertical} />
      {SHAPES.map(({ shape: kind, label, Icon }) => (
        <ToolButton
          key={kind}
          label={label}
          active={kind === shape || (kind === "rectangle" && shape === "square")}
          onClick={() => onPick(kind)}
        >
          <Icon size={19} strokeWidth={1.75} />
        </ToolButton>
      ))}
    </div>
  );
}
