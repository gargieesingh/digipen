// The Shell host consumes the same editor as Canvas without importing WebKit or Tauri.
export {
  Editor,
  drawShape,
  drawSelection,
  drawLaser,
  INK_COLORS,
  widthToolFor,
  TEXT_LINE_HEIGHT,
  textLines,
  LocalHistory,
  elementOutline,
  nextInkColor,
  nextInkWidth,
  strokeOutline,
  HIGHLIGHTER_OPACITY,
} from "@digipen/ink-engine";
