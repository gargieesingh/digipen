import { TEXT_LINE_HEIGHT, textFont, type TextEditRequest } from "@digipen/ink-engine";
import { useEffect, useRef } from "react";

/**
 * The text box shown while typing. It uses the same font, size, line height and color as
 * the finished text, so committing it does not move anything.
 */
export function TextEditor({
  request,
  onChange,
  onCommit,
}: {
  request: TextEditRequest;
  onChange: (text: string) => void;
  onCommit: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Focus once the window has keyboard focus (requested by the overlay before showing this).
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const focus = () => {
      element.focus();
      element.setSelectionRange(element.value.length, element.value.length);
    };
    focus();
    const retry = window.setTimeout(focus, 80);
    return () => window.clearTimeout(retry);
  }, [request.id, request.at.x, request.at.y]);

  return (
    <textarea
      ref={ref}
      defaultValue={request.text}
      spellCheck={false}
      rows={1}
      onChange={(e) => onChange(e.currentTarget.value)}
      onKeyDown={(e) => {
        // Esc or Ctrl+Enter finishes; Enter starts a new line.
        if (e.key === "Escape" || (e.key === "Enter" && e.ctrlKey)) {
          e.preventDefault();
          onCommit();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute m-0 resize-none overflow-hidden rounded-sm border border-dashed border-blue-500/70 bg-white/10 p-0 outline-none"
      style={{
        // Offset by the 1px border so typed text sits exactly where it will be drawn.
        left: request.at.x - 1,
        top: request.at.y - 1,
        font: textFont(request.fontSize),
        lineHeight: TEXT_LINE_HEIGHT,
        color: request.color,
        caretColor: request.color,
        minWidth: request.fontSize,
        whiteSpace: "pre",
        // Grows with its content in Chromium/WebView2.
        fieldSizing: "content",
      }}
    />
  );
}
