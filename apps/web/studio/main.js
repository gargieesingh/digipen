// Plays one demo scene. Open /studio/?scene=lesson (or sketch, share, flow) while editing.
// record.mjs adds &record and steps the same scene one frame at a time.
import symbols from "../toolbar.svg?raw";
import { scenes } from "./scenes.js";
import { FRAME } from "./desktop.js";

document.body.insertAdjacentHTML("afterbegin", symbols);
const params = new URLSearchParams(location.search);
const scene = scenes[params.get("scene")] ?? scenes.lesson;
let frames = scene(document.querySelector("#stage"));
await document.fonts.ready;
// Keep every captured page decoded so that no frame shows a half-loaded picture.
const ready = await Promise.all(
  scene.pages.map(async (page) => {
    const img = new Image();
    img.src = `./cap/${page}.png`;
    await img.decode();
    return img;
  }),
);
if (params.has("record")) {
  window.nextFrame = async () => {
    const { done } = frames.next();
    await Promise.all([...document.images].map((img) => img.decode()));
    return !done && ready.length > 0;
  };
} else {
  setInterval(() => {
    if (!frames.next().done) return;
    document.querySelector("#stage").replaceChildren();
    frames = scene(document.querySelector("#stage"));
  }, FRAME);
}
