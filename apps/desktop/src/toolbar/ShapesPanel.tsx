import type { ShapeKind } from "@digipen/ink-engine";
import { Cloud, Diamond, Minus, Triangle } from "lucide-react";
import { FaArrowRight, FaFillDrip, FaPencilAlt, FaRegCircle, FaRegSquare } from "react-icons/fa";
import { Divider, ToolButton } from "./controls";

const SHAPES = [
  { shape: "cloud", label: "Cloud", Icon: Cloud },
  { shape: "rectangle", label: "Square or rectangle (Shift for square)", Icon: FaRegSquare },
  { shape: "circle", label: "Circle", Icon: FaRegCircle },
  { shape: "triangle", label: "Triangle", Icon: Triangle },
  { shape: "diamond", label: "Diamond", Icon: Diamond },
  { shape: "line", label: "Line", Icon: Minus },
  { shape: "arrow", label: "Arrow", Icon: FaArrowRight },
] as const;

export function ShapeIcon({ shape }: { shape: ShapeKind }) {
  const kind = shape === "square" ? "rectangle" : shape;
  const Icon = SHAPES.find((item) => item.shape === kind)?.Icon ?? FaRegSquare;
  return <Icon size={18} />;
}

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
        aria-label={filled ? "Fill" : "Outline"}
        title={filled ? "Fill" : "Outline"}
        aria-pressed={filled}
        onClick={onToggleFill}
        className={`flex h-8 ${vertical ? "w-8" : "w-[88px]"} shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm ${
          filled ? "bg-amber-500 text-neutral-900" : "bg-white hover:bg-neutral-100"
        }`}
      >
        <FaFillDrip size={17} />
        {!vertical && (filled ? "Fill" : "Outline")}
      </button>
      <button
        type="button"
        aria-label="Sketch"
        title="Sketch"
        aria-pressed={sketch}
        onClick={onToggleSketch}
        className={`flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg ${vertical ? "w-8" : "px-2"} text-sm ${
          sketch ? "bg-amber-500 text-neutral-900" : "bg-white hover:bg-neutral-100"
        }`}
      >
        <FaPencilAlt size={16} />
        {!vertical && "Sketch"}
      </button>
      <Divider vertical={vertical} />
      {SHAPES.map(({ shape: kind, label, Icon }) => (
        <ToolButton
          key={kind}
          label={label}
          active={kind === shape || (kind === "rectangle" && shape === "square")}
          onClick={() => onPick(kind)}
        >
          <Icon size={18} />
        </ToolButton>
      ))}
    </div>
  );
}
