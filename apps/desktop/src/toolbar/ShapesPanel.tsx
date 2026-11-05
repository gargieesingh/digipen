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
import { MenuItem, SectionTitle } from "./controls";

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
    <div>
      <SectionTitle>Shapes · hold Shift for perfect shapes</SectionTitle>
      <div className="grid grid-cols-3 gap-1">
        {SHAPES.map(({ shape: kind, label, Icon }) => (
          <MenuItem
            key={kind}
            label={label}
            icon={<Icon size={16} strokeWidth={1.75} />}
            active={kind === shape}
            onClick={() => onPick(kind)}
          />
        ))}
      </div>
    </div>
  );
}
