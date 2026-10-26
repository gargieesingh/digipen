import { WIDTH_PRESETS, WIDTH_RANGES, type WidthTool } from "@digipen/ink-engine";
import { SectionTitle } from "./controls";

const TOOL_NAMES: Record<WidthTool, string> = {
  pen: "Pen",
  highlighter: "Highlighter",
  eraser: "Eraser",
  shape: "Shapes",
  text: "Text",
};

/** Width (or text size) of the current tool: three presets plus a slider. */
export function WidthControl({
  tool,
  width,
  onChange,
}: {
  tool: WidthTool;
  width: number;
  onChange: (width: number) => void;
}) {
  const range = WIDTH_RANGES[tool];
  const presets = WIDTH_PRESETS[tool];
  const isText = tool === "text";
  return (
    <div>
      <SectionTitle>
        {isText ? "Text size" : `${TOOL_NAMES[tool]} width`} · {width}px
      </SectionTitle>
      <div className="flex items-center gap-3">
        <div className="flex gap-1">
          {presets.map((preset, index) => (
            <button
              key={preset}
              type="button"
              title={`${preset}px`}
              aria-label={`${preset} pixels`}
              aria-pressed={preset === width}
              onClick={() => onChange(preset)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                preset === width ? "bg-blue-50 ring-1 ring-blue-200" : "hover:bg-neutral-100"
              }`}
            >
              {isText ? (
                <span style={{ fontSize: [11, 14, 18][index] }}>A</span>
              ) : (
                <span
                  className="rounded-full bg-neutral-700"
                  style={{ width: PRESET_DOTS[index], height: PRESET_DOTS[index] }}
                />
              )}
            </button>
          ))}
        </div>
        <input
          type="range"
          min={range.min}
          max={range.max}
          value={width}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
          className="w-full accent-blue-600"
          aria-label="Width"
        />
      </div>
    </div>
  );
}

/** Preview dot sizes for the small, medium and large preset. */
const PRESET_DOTS = [5, 9, 14] as const;
