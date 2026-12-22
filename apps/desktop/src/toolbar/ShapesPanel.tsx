import type { ShapeKind } from "@digipen/ink-engine";
import {
  Circle,
  Minus,
  MoveUpRight,
  RectangleHorizontal,
  Square,
  Triangle,
  type LucideIcon,
} from "lucide-react";
import { ToolButton } from "./controls";

const SHAPES: { shape: ShapeKind; label: string; Icon: LucideIcon }[] = [
  { shape: "rectangle", label: "Rectangle", Icon: RectangleHorizontal },
  { shape: "square", label: "Square", Icon: Square },
  { shape: "circle", label: "Circle", Icon: Circle },
  { shape: "triangle", label: "Triangle", Icon: Triangle },
  { shape: "line", label: "Line", Icon: Minus },
  { shape: "arrow", label: "Arrow", Icon: MoveUpRight },
];

/** The shape to draw. Hold Shift for perfect squares and circles or 15° lines. */
export function ShapesPanel({
  shape,
  onPick,
}: {
  shape: ShapeKind;
  onPick: (shape: ShapeKind) => void;
}) {
  return (
    <div role="group" aria-label="Shapes" className="flex justify-center gap-2">
      {SHAPES.map(({ shape: kind, label, Icon }) => (
        <ToolButton key={kind} label={label} active={kind === shape} onClick={() => onPick(kind)}>
          <Icon size={21} strokeWidth={1.75} />
        </ToolButton>
      ))}
    </div>
  );
}
