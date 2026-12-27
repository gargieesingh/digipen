// The Shell host consumes the same editor as Canvas without importing WebKit or Tauri.
export {
  Editor,
  drawShape,
  drawSelection,
  drawLaser,
  drawLaserDot,
  drawEraserCircle,
  DEFAULT_PRESSURE,
  TOOLBAR_COLORS,
  WIDTHS,
  widthToolFor,
  TEXT_LINE_HEIGHT,
  textLines,
  LocalHistory,
  elementOutline,
  strokeOutline,
  HIGHLIGHTER_OPACITY,
} from "@digipen/ink-engine";
