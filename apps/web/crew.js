import { animate, inView, scroll, stagger } from "framer-motion/dom";

// Only the verb's letters move. The highlighted suffix stays in normal flow.
const words = ["Draw on", "Annotate", "Write on", "Teach from"];
const verb = document.querySelector(".verb");
const slot = verb.parentElement;
const header = verb.closest("h1");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let wordIndex = 0,
  rotating = false;

// Match the visible width of each phrase without moving the highlighted words.
function fitVerb() {
  if (verb.offsetWidth) verb.style.scale = slot.offsetWidth / verb.offsetWidth + " 1";
}
new ResizeObserver(fitVerb).observe(verb);
function letters(text) {
  verb.replaceChildren(
    ...Array.from(text, (letter) => {
      const span = document.createElement("span");
      span.textContent = letter === " " ? "\u00a0" : letter;
      return span;
    }),
  );
  fitVerb();
}
async function rotate() {
  if (rotating || motion.matches || document.hidden || header.getBoundingClientRect().bottom < 0)
    return;
  rotating = true;
  await animate(
    [...verb.children],
    { y: "-105%", opacity: 0, rotateX: 60 },
    { duration: 0.32, delay: stagger(0.02), ease: "easeIn" },
  );
  wordIndex = (wordIndex + 1) % words.length;
  letters(words[wordIndex]);
  await animate(
    [...verb.children],
    { y: ["100%", "0%"], opacity: [0, 1], rotateX: [-60, 0] },
    { duration: 0.47, delay: stagger(0.028), ease: [0.18, 0.85, 0.32, 1] },
  );
  rotating = false;
}
letters(words[0]);
setInterval(rotate, 3200);
if (!motion.matches) {
  animate(
    ".hero p, .hero .actions",
    { opacity: [0, 1], y: [16, 0] },
    { duration: 0.55, delay: stagger(0.09), ease: "easeOut" },
  );
  animate(
    [...verb.children],
    { y: ["80%", "0%"], opacity: [0, 1] },
    { duration: 0.44, delay: stagger(0.035), ease: "easeOut" },
  );
  animate(
    ".sketch [data-friend]",
    { y: [35, 0], opacity: [0, 1], scale: [0.75, 1] },
    { type: "spring", stiffness: 165, damping: 15, delay: stagger(0.14, { startDelay: 0.22 }) },
  );
}
const ease = [0.2, 0.82, 0.22, 1];
const pop = { type: "spring", stiffness: 230, damping: 17 };

for (const friend of document.querySelectorAll("[data-friend]")) {
  friend.setAttribute("aria-hidden", "true");
  function hop() {
    if (motion.matches) return;
    animate(friend, { y: ["0%", "-9%", "0%"], rotate: [0, -7, 4, 0] }, { duration: 0.52 });
  }
  friend.addEventListener("pointerenter", hop);
}

function animateCrew() {
  const row = document.querySelector(".pals");
  const actors = [...row.children];
  const friends = actors.map((actor) => actor.firstElementChild);
  friends.forEach((friend, i) => friend.style.setProperty("--beat", -i * 0.62 + "s"));
  function follow(event) {
    const bounds = row.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width;
    friends.forEach((friend, i) => {
      const direction = Math.max(-1, Math.min(1, (position - (i + 0.5) / friends.length) * 3));
      friend.style.setProperty("--lean", direction * 7 + "deg");
    });
  }
  function reset() {
    for (const friend of friends) friend.style.removeProperty("--lean");
  }
  const footer = row.closest("footer");
  footer.addEventListener("pointermove", follow);
  footer.addEventListener("pointerleave", reset);
  footer.addEventListener("pointercancel", reset);
  let entrance;
  const stop = inView(
    row,
    () => {
      row.classList.add("is-visible");
      entrance = animate(
        actors,
        { y: ["110%", "0%"] },
        { ...pop, delay: stagger(0.115, { from: "center" }) },
      );
      return () => {
        row.classList.remove("is-visible");
        entrance.complete();
        reset();
      };
    },
    { amount: 0.12 },
  );
  return () => {
    stop();
    entrance?.complete();
    row.classList.remove("is-visible");
    footer.removeEventListener("pointermove", follow);
    footer.removeEventListener("pointerleave", reset);
    footer.removeEventListener("pointercancel", reset);
    reset();
  };
}

function scrollMotion() {
  const scene = document.querySelector(".scene");
  const stopDepth = scroll(
    (progress) => {
      scene.style.setProperty("--depth", progress * 58 + "px");
    },
    { target: scene, offset: ["start start", "end start"] },
  );
  const stopReveal = inView(
    "#features h2,.demo,.instructions,.switching,.ask,details,.finale h2,.finale .actions",
    (item) => {
      const card = item.matches(".demo");
      const targets = item.matches(".instructions") ? [...item.children] : item;
      animate(
        targets,
        {
          opacity: [0, 1],
          y: [card ? 34 : 18, 0],
          scale: [card ? 0.96 : 1, 1],
        },
        { duration: card ? 0.58 : 0.44, ease, delay: stagger(0.055) },
      );
      const friend = item.querySelector("[data-friend]");
      if (friend) animate(friend, { scale: [0.65, 1], rotate: [-12, 0] }, { ...pop, delay: 0.15 });
    },
    { margin: "0px 0px -4% 0px" },
  );
  const stopInk = inView(".try svg, .ask svg, .margin-art, .finale h2 svg", (svg) => {
    const strokes = svg.querySelectorAll("path:not([fill]), path[fill=none]");
    if (strokes.length)
      animate(
        strokes,
        { pathLength: [0, 1] },
        { duration: 0.76, delay: stagger(0.12, { startDelay: 0.12 }), ease: "easeInOut" },
      );
  });
  const stopCrew = animateCrew();
  return () => {
    stopDepth();
    scene.style.removeProperty("--depth");
    stopReveal();
    stopInk();
    stopCrew();
  };
}

let stopMotion;
function updateMotion() {
  stopMotion?.();
  stopMotion = motion.matches ? null : scrollMotion();
}
motion.addEventListener("change", updateMotion);
updateMotion();
