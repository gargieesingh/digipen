import { PAINT_COLORS, sameColor } from "./colors";
import { ColorSwatch, SectionTitle } from "./controls";

/** All 20 Paint colors plus a custom color picker. */
export function ColorsPanel({
  color,
  onPick,
}: {
  color: string;
  onPick: (color: string, close: boolean) => void;
}) {
  return (
    <div>
      <SectionTitle>Colors</SectionTitle>
      <div className="grid grid-cols-10 gap-0.5">
        {PAINT_COLORS.map((c) => (
          <ColorSwatch
            key={c.value}
            name={c.name}
            value={c.value}
            selected={sameColor(c.value, color)}
            onClick={() => onPick(c.value, true)}
            size={20}
          />
        ))}
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 hover:bg-neutral-100">
        <input
          type="color"
          value={color}
          onChange={(e) => onPick(e.currentTarget.value.toUpperCase(), false)}
          className="h-6 w-8 cursor-pointer rounded border border-neutral-300 bg-transparent p-0"
        />
        <span>Custom color…</span>
      </label>
    </div>
  );
}
