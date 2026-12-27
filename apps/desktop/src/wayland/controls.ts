import {
  nextInkColor,
  nextInkWidth,
  widthToolFor,
  type Editor,
  type ShapeKind,
  type ToolName,
} from "@digipen/ink-engine";

const tools: ToolName[] = ["pen", "highlighter", "eraser", "select", "laser"];
const shapes: ShapeKind[] = ["diamond", "square", "cloud", "circle", "triangle", "line", "arrow"];

export function controls(editor: Editor, refresh: () => void, keyboard: (on: boolean) => void) {
  const panel = document.createElement("div");
  panel.style.cssText =
    "position:fixed;top:48px;left:0;width:420px;display:flex;background:#243859;height:44px";

  function add(label: string, run: () => void) {
    const node = document.createElement("button");
    node.textContent = label;
    node.style.cssText =
      "flex:1;padding:0;border:0;background:transparent;color:white;font:13px sans-serif";
    node.onclick = () => {
      refresh();
      run();
    };
    panel.append(node);
    return node;
  }

  function updateWidth() {
    const state = editor.toolState;
    const key = widthToolFor(state.tool);
    width.disabled = !key;
    width.textContent = key ? state.widths[key] + " px" : "Auto";
  }

  const toolButton = add("pen", () => {
    const current = editor.toolState;
    const tool = tools[(tools.indexOf(current.tool) + 1) % tools.length]!;
    editor.setToolState({ ...current, tool });
    keyboard(tool === "text");
    toolButton.textContent = tool;
    updateWidth();
  });
  const shapeButton = add("diamond", () => {
    const current = editor.toolState;
    const index = current.tool === "shape" ? shapes.indexOf(current.shape) : -1;
    const shape = shapes[(index + 1) % shapes.length]!;
    editor.setToolState({ ...current, tool: "shape", shape });
    shapeButton.textContent = shape;
    keyboard(false);
    toolButton.textContent = "shape";
    updateWidth();
  });
  const fill = add("outline", () => {
    const state = editor.toolState;
    const filled = !state.filled && !state.sketch;
    const sketch = state.filled;
    editor.setToolState({ ...state, filled, sketch });
    fill.textContent = filled ? "solid" : sketch ? "sketch" : "outline";
  });
  const swatch = add("●", () => {
    const state = editor.toolState;
    const color = nextInkColor(state.color);
    editor.setToolState({ ...state, color });
    editor.recolorSelection(color);
    swatch.style.color = color;
  });
  swatch.style.color = editor.toolState.color;
  swatch.style.fontSize = "24px";
  const width = add("Size", () => {
    editor.setToolState(nextInkWidth(editor.toolState));
    updateWidth();
  });
  updateWidth();
  function enableText() {
    if (!tools.includes("text")) tools.push("text");
  }
  function refreshControls() {
    const state = editor.toolState;
    toolButton.textContent = state.tool;
    if (state.tool === "shape") shapeButton.textContent = state.shape;
    fill.textContent = state.filled ? "solid" : state.sketch ? "sketch" : "outline";
    swatch.style.color = state.color;
    updateWidth();
  }
  return { panel, enableText, refreshControls };
}
