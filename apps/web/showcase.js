import { animate } from "framer-motion/dom";
import { createElement, Play, Square } from "lucide";
import "./crew.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const dialog = document.querySelector("#preview");
const preview = dialog.querySelector(".preview-film");

function setPlayback(picture, playing) {
  const source = picture.querySelector("source");
  const media = playing ? "not all" : "all";
  if (source.media === media) return;
  source.media = media;
  const img = picture.querySelector("img");
  if (playing) img.src = img.src;
}

function playbackControl(scope, button, name) {
  let playing = !reduced.matches;
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  });
  function update() {
    const label = (playing ? "Stop " : "Play ") + name;
    button.setAttribute("aria-label", label);
    button.title = label;
    const icon = createElement(playing ? Square : Play);
    icon.setAttribute("fill", "currentColor");
    button.replaceChildren(icon);
    if (!scope.matches(".switching")) button.append(label);
    for (const picture of scope.querySelectorAll("picture")) {
      setPlayback(picture, playing && visible.has(picture) && (!dialog.open || scope === preview));
    }
  }
  function watch() {
    observer.disconnect();
    visible.clear();
    for (const picture of scope.querySelectorAll("picture")) observer.observe(picture);
    playing = !reduced.matches;
    update();
  }
  button.onclick = () => {
    playing = !playing;
    update();
  };
  reduced.addEventListener("change", watch);
  watch();
  return { watch, update };
}
const demos = playbackControl(
  document.querySelector(".showcase"),
  document.querySelector(".demos"),
  "demos",
);
const films = [
  demos,
  playbackControl(
    document.querySelector("#guide .switching"),
    document.querySelector(".flow"),
    "pen and mouse demo",
  ),
  playbackControl(
    document.querySelector("#contribute .switching"),
    document.querySelector(".contribution"),
    "GitHub contribution demo",
  ),
];
const detail = playbackControl(preview, dialog.querySelector(".playback"), "demo");
for (const button of document.querySelectorAll(".enlarge")) {
  button.onclick = () => {
    const origin = button.getBoundingClientRect();
    dialog.querySelector("h3").textContent =
      button.closest("article")?.querySelector("h3").textContent ??
      (button.closest("#contribute")
        ? "Example contribution on GitHub"
        : "From mouse to pen and back");
    preview.replaceChildren(button.querySelector("picture").cloneNode(true));
    dialog.showModal();
    detail.watch();
    films.forEach((film) => film.update());
    if (!reduced.matches) {
      const target = dialog.getBoundingClientRect();
      animate(
        dialog,
        {
          opacity: [0, 1, 1],
          scale: [origin.width / target.width, 1],
          x: [origin.left - target.left + (origin.width - target.width) / 2, 0],
          y: [origin.top - target.top + (origin.height - target.height) / 2, 0],
        },
        { duration: 0.4, ease: [0.22, 0.85, 0.2, 1] },
      );
    }
  };
}
dialog.addEventListener("close", () => {
  preview.replaceChildren();
  detail.watch();
  films.forEach((film) => film.update());
});
