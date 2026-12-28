import type { ReactNode } from "react";

export function ToolButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:text-neutral-300 disabled:hover:bg-transparent ${
        active ? "bg-neutral-50 ring-1 ring-inset ring-neutral-950" : "hover:bg-neutral-100"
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
  vertical = false,
  size = 18,
}: {
  name: string;
  value: string;
  selected: boolean;
  onClick: () => void;
  vertical?: boolean;
  size?: number;
}) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={selected}
      onClick={onClick}
      className={`flex ${vertical ? "w-8 h-7" : "h-8 w-7"} shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100`}
    >
      <span
        className={`rounded-[5px] border border-neutral-950 ${
          selected ? "ring-2 ring-neutral-950 ring-offset-1" : ""
        }`}
        style={{ backgroundColor: value, width: size, height: size }}
      />
    </button>
  );
}

export function Divider({ vertical = false }: { vertical?: boolean }) {
  return (
    <span className={`${vertical ? "my-1 w-6 h-px" : "mx-1 h-6 w-px"} shrink-0 bg-neutral-300`} />
  );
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

/** A labelled action in the menu panel. */
export function MenuItem({
  label,
  icon,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors disabled:text-neutral-300 disabled:hover:bg-transparent ${
        active ? "bg-blue-50 text-blue-600" : "hover:bg-neutral-100"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
