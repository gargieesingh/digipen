import { TEXT_LINE_HEIGHT, textFont, type Editor, type TextEditRequest } from "@digipen/ink-engine";
import { placeField } from "./placement";

/** Only mount a field during an explicit edit. Keep typed data in this view. */
export function textField(editor: Editor, refresh: () => void) {
  const field = document.createElement("textarea");
  field.spellcheck = false;
  field.wrap = "off";
  field.setAttribute("aria-label", "Annotation");
  field.style.cssText =
    "position:fixed;max-width:100vw;max-height:100vh;background:#ffffffbf;padding:0;border:0";
  let original = "";
  let requested = { x: 0, y: 0 };
  let composing = false;

  function position() {
    const edit = editor.editingText;
    if (!edit) return;
    // Measure from the initial click each time, so shrinking text or resizing is reversible.
    field.style.width = "240px";
    field.style.height = "100px";
    field.style.width = Math.max(240, field.scrollWidth + 2) + "px";
    field.style.height = Math.max(100, field.scrollHeight) + "px";
    const point = placeField(
      requested,
      { width: innerWidth, height: innerHeight },
      field.getBoundingClientRect(),
    );
    field.style.left = point.x + "px";
    field.style.top = point.y + "px";
    editor.setEditingText(composing ? edit.text : field.value, point);
  }
  window.addEventListener("resize", position);
  field.addEventListener("compositionstart", () => {
    composing = true;
  });
  field.addEventListener("compositionend", () => {
    composing = false;
    position();
  });
  field.oninput = position;
  field.onblur = () => {
    if (editor.editingText) editor.commitText(editor.editingText.text);
    refresh();
  };
  field.onkeydown = (event) => {
    if (event.isComposing || composing) return;
    if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
      event.preventDefault();
      editor.commitText(event.key === "Escape" ? original : field.value);
      refresh();
    }
  };

  return (edit: TextEditRequest | null) => {
    composing = false;
    if (!edit) {
      field.remove();
      return;
    }
    requested = edit.at;
    original = field.value = edit.text;
    field.style.font = textFont(edit.fontSize);
    field.style.lineHeight = String(TEXT_LINE_HEIGHT);
    field.style.color = edit.color;
    document.body.append(field);
    position();
    field.focus();
  };
}
