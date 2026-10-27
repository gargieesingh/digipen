import { Eraser, Menu, PenLine, Shapes, Sparkles, Undo2, X, ChevronDown } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useState, type ReactNode } from "react";
import { useMode } from "../shared/mode";
import { QUICK_COLORS } from "./colors";

type Tool = "pen" | "shapes" | "laser" | "eraser";

/**
 * Horizontal toolbar shown at the top of the active monitor in draw mode.
 *
 * Tool and color choices are local for now; they are connected to drawing in step 4.
 */
export function ToolbarApp() {
  const mode = useMode();
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>(QUICK_COLORS[0].value);

  return (
    <div
      className={`flex h-full w-full items-center justify-center transition-opacity duration-150 ease-out ${
        mode === "draw" ? "opacity-100" : "opacity-0"
      }`}
    >
      <div className="flex h-11 items-center gap-0.5 rounded-xl border border-neutral-200 bg-white px-1.5 text-neutral-700 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
        <ToolButton label="Pen" active={tool === "pen"} onClick={() => setTool("pen")}>
          <PenLine size={18} strokeWidth={1.75} />
        </ToolButton>

        <Divider />

        {QUICK_COLORS.map((c) => (
          <ColorSwatch
            key={c.value}
            name={c.name}
            value={c.value}
            selected={color === c.value}
            onClick={() => setColor(c.value)}
          />
        ))}
        <ToolButton label="More colors">
          <ChevronDown size={16} strokeWidth={1.75} />
        </ToolButton>

        <Divider />

        <ToolButton label="Shapes" active={tool === "shapes"} onClick={() => setTool("shapes")}>
          <Shapes size={18} strokeWidth={1.75} />
        </ToolButton>
        <ToolButton
          label="Laser pointer"
          active={tool === "laser"}
          onClick={() => setTool("laser")}
        >
          <Sparkles size={18} strokeWidth={1.75} />
        </ToolButton>
        <ToolButton label="Eraser" active={tool === "eraser"} onClick={() => setTool("eraser")}>
          <Eraser size={18} strokeWidth={1.75} />
        </ToolButton>

        <Divider />

        <ToolButton label="Undo">
          <Undo2 size={18} strokeWidth={1.75} />
        </ToolButton>
        <ToolButton label="Menu">
          <Menu size={18} strokeWidth={1.75} />
        </ToolButton>

        <Divider />

        <ToolButton label="Close DigiPen" onClick={closeDigiPen}>
          <X size={18} strokeWidth={1.75} />
        </ToolButton>
      </div>
    </div>
  );
}

/** Closes the overlays and toolbar; DigiPen keeps running in the tray. */
function closeDigiPen() {
  void invoke("close_digipen");
}

function ToolButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
        active ? "bg-blue-50 text-blue-600" : "hover:bg-neutral-100"
      }`}
    >
      {children}
    </button>
  );
}

function ColorSwatch({
  name,
  value,
  selected,
  onClick,
}: {
  name: string;
  value: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      onClick={onClick}
      className={`flex h-8 w-7 items-center justify-center rounded-lg hover:bg-neutral-100`}
    >
      <span
        className={`h-[18px] w-[18px] rounded-full border border-neutral-300 ${
          selected ? "ring-2 ring-blue-500 ring-offset-1" : ""
        }`}
        style={{ backgroundColor: value }}
      />
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-6 w-px bg-neutral-200" />;
}
