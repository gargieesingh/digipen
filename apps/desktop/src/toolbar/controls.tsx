import type { ReactNode } from "react";

export function ToolButton({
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
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
        active ? "bg-blue-50 text-blue-600" : "hover:bg-neutral-100"
      }`}
    >
      {children}
    </button>
  );
}

export function ColorSwatch({
  name,
  value,
  selected,
  onClick,
  size = 18,
}: {
  name: string;
  value: string;
  selected: boolean;
  onClick: () => void;
  size?: number;
}) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={selected}
      onClick={onClick}
      className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100"
    >
      <span
        className={`rounded-full border border-neutral-300 ${
          selected ? "ring-2 ring-blue-500 ring-offset-1" : ""
        }`}
        style={{ backgroundColor: value, width: size, height: size }}
      />
    </button>
  );
}

export function Divider() {
  return <span className="mx-1 h-6 w-px shrink-0 bg-neutral-200" />;
}

/** A panel that opens below the toolbar. */
export function Popover({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1.5 rounded-xl border border-neutral-200 bg-white p-3 text-sm text-neutral-700 shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-xs font-medium text-neutral-500">{children}</div>;
}
