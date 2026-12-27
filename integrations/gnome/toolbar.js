import Clutter from "gi://Clutter";
import St from "gi://St";
import { TOOLBAR_COLORS, WIDTHS, widthToolFor } from "./ink.js";

const base = "font-size: 13px; font-weight: 600; padding: 6px 8px; border-radius: 7px;";
const plain = "background-color: #f8fafc; color: #172137;";
const active = "background-color: #2456ce; color: #ffffff;";
const title = (s) => s[0].toUpperCase() + s.slice(1);

export function createToolbar(editor, actions) {
  const bar = new St.BoxLayout({
    orientation: Clutter.Orientation.VERTICAL,
    style: "background-color: #ffffff; border-radius: 12px; padding: 5px; spacing: 4px;",
  });
  const row = () => {
    const box = new St.BoxLayout({ style: "spacing: 3px;" });
    bar.add_child(box);
    return box;
  };
  const tools = row();
  const options = row();
  const shapes = row();
  const refreshers = [];
  const buttons = new Map();
  const refresh = () => {
    const state = editor.toolState;
    for (const update of refreshers) update(state);
    shapes.visible = state.tool === "shape";
  };
  const update = (patch) => editor.setToolState({ ...editor.toolState, ...patch });
  function add(parent, label, run, selected) {
    const button = new St.Button({ label, style: base + plain });
    button.connect("clicked", () => {
      actions.run(run);
      refresh();
      actions.fit();
    });
    if (selected)
      refreshers.push((state) => {
        button.style = base + (selected(state) ? active : plain);
      });
    parent.add_child(button);
    buttons.set(label, button);
    return button;
  }

  const toggle = add(tools, "DigiPen · Draw", actions.toggle);
  toggle.style = base + "background-color: #172137; color: white;";
  for (const tool of ["pen", "highlighter", "text", "select", "shape", "laser", "eraser"]) {
    add(
      tools,
      title(tool),
      () => update({ tool }),
      (s) => s.tool === tool,
    );
  }
  add(tools, "Undo", actions.undo);
  add(tools, "Redo", actions.redo);
  add(tools, "Delete", () => editor.deleteSelection());
  add(tools, "Clear", actions.clear);

  for (let i = 0; i < 5; i++) {
    const button = add(options, "Size " + (i + 1), () => {
      const state = editor.toolState;
      const key = widthToolFor(state.tool);
      if (key) update({ widths: { ...state.widths, [key]: WIDTHS[key][i] } });
    });
    refreshers.push((state) => {
      const key = widthToolFor(state.tool);
      button.visible = Boolean(key);
      if (!key) return;
      const width = WIDTHS[key][i];
      button.label = "●";
      button.accessible_name = `Size ${width}`;
      button.style =
        base + (state.widths[key] === width ? active : plain) + `font-size: ${7 + 2 * i}px;`;
    });
  }

  let offset = 0;
  const count = 6;
  const colors = TOOLBAR_COLORS;
  const page = (delta) => {
    offset = (offset + delta + colors.length) % colors.length;
  };
  add(options, "‹", () => page(-count));
  for (let i = 0; i < count; i++) {
    const current = () => colors[(offset + i) % colors.length];
    const button = add(options, "Color " + (i + 1), () => {
      const color = current().value;
      editor.recolorSelection(color);
      update({ color });
    });
    button.label = "";
    refreshers.push((s) => {
      const { name, value } = current();
      const ring = value.toLowerCase() === s.color.toLowerCase() ? "#2563eb" : "#cbd5e1";
      button.accessible_name = name;
      button.style = `background-color: ${value}; width: 22px; height: 22px; border-radius: 14px; border: 3px solid ${ring};`;
    });
  }
  add(options, "›", () => page(count));
  add(
    options,
    "Pressure",
    () => update({ pressureEnabled: !editor.toolState.pressureEnabled }),
    (s) => s.pressureEnabled,
  );

  for (const shape of [
    "cloud",
    "square",
    "rectangle",
    "circle",
    "triangle",
    "diamond",
    "line",
    "arrow",
  ]) {
    add(
      shapes,
      title(shape),
      () => update({ shape }),
      (s) => s.shape === shape,
    );
  }
  for (const label of ["Outline", "Fill", "Sketch"]) {
    const filled = label === "Fill";
    const sketch = label === "Sketch";
    const button = add(
      shapes,
      label,
      () => update({ filled, sketch }),
      (s) => s.filled === filled && s.sketch === sketch,
    );
    refreshers.push((s) => {
      button.visible = !["line", "arrow"].includes(s.shape);
    });
  }
  refresh();
  return { bar, toggle, buttons };
}
