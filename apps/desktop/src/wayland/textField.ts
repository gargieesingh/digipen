import { textFont, type Editor, type TextEditRequest } from "@digipen/ink-engine";
import { placeField } from "./placement";

/** Only mount a field during an explicit edit. Keep typed data in this view. */
export function textField(editor: Editor, refresh: () => void) {
  const field = document.createElement("textarea");
  field.spellcheck = false;
  field.setAttribute("aria-label", "Annotation");
  field.style.cssText =
    "position:fixed;max-width:95vw;max-height:75vh;line-height:1.25;background:#ffffffbf";
  let original = "";

  function position() {
    if (!editor.editingText) return;
    const point = placeField(
      editor.editingText.at,
      { width: innerWidth, height: innerHeight },
      field.getBoundingClientRect(),
    );
    field.style.left = point.x + "px";
    field.style.top = point.y + "px";
  }
  window.addEventListener("resize", position);
  field.oninput = () => editor.setEditingText(field.value);
  field.onblur = () => {
    if (editor.editingText) editor.commitText(field.value);
    refresh();
  };
  field.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
      event.preventDefault();
      editor.commitText(event.key === "Escape" ? original : field.value);
      refresh();
    }
  };

  return (edit: TextEditRequest | null) => {
    if (!edit) {
      field.remove();
      return;
    }
    original = field.value = edit.text;
    field.style.font = textFont(edit.fontSize);
    field.style.color = edit.color;
    document.body.append(field);
    position();
    field.focus();
  };
}
