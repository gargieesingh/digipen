import { DEFAULT_TOOL_STATE } from "@digipen/ink-engine";
import meetIcons from "./meet-icons.svg?raw";
import { Desktop, TOP, html } from "./desktop.js";
import { curve, handwriting, loop } from "./handwriting.js";

const runs = Array.from({ length: 48 }, (_, i) => "run" + String(i).padStart(2, "0"));

/** Teach a lesson: the Transformer diagram on Wikipedia. */
function* lesson(stage) {
  const desk = new Desktop(stage, "wiki", { tool: "highlighter", color: "#FACC15" });
  desk.show("article");
  desk.use("mouse");
  desk.at = { x: 560, y: 470 };
  yield* desk.wait(900);
  yield* desk.press(936, 280);
  desk.show("viewer");
  yield* desk.wait(800);
  desk.use("pen");
  yield* desk.wait(300);
  yield* desk.stroke(
    curve([
      [348, 553],
      [520, 552],
      [690, 554],
    ]),
    420,
  );
  yield* desk.wait(250);
  yield* desk.pick("pen");
  yield* desk.color("#FF7F27");
  yield* desk.stroke(loop(487, 358, 59, 104, 5), 560);
  yield* desk.write(handwriting("Encoder", 128, 270, 38, 11));
  yield* desk.write(handwriting("reads", 168, 332, 32, 5));
  yield* desk.stroke(
    curve([
      [318, 300],
      [370, 292],
      [418, 314],
    ]),
    300,
  );
  yield* desk.stroke(
    curve([
      [401, 298],
      [419, 314],
      [419, 314],
      [397, 322],
    ]),
    260,
  );
  yield* desk.wait(250);
  yield* desk.stroke(loop(603, 300, 61, 156, 9), 640);
  yield* desk.write(handwriting("Decoder", 792, 270, 38, 19));
  yield* desk.write(handwriting("writes", 832, 332, 32, 23));
  yield* desk.stroke(
    curve([
      [778, 300],
      [728, 290],
      [678, 312],
    ]),
    300,
  );
  yield* desk.stroke(
    curve([
      [697, 296],
      [677, 312],
      [677, 312],
      [700, 321],
    ]),
    260,
  );
  yield* desk.move(760, 440);
  yield* desk.wait(2600);
}
lesson.pages = ["wiki-window", "wiki-article", "wiki-viewer"];

/** Sketch a connection: adds the missing cache to a system design on GitHub. */
function* sketch(stage) {
  const widths = { ...DEFAULT_TOOL_STATE.widths, pen: 5 };
  const desk = new Desktop(stage, "github", { color: "#111827", widths });
  desk.show("design");
  desk.at = { x: 600, y: 480 };
  yield* desk.wait(900);
  yield* desk.color("#3F48CC");
  yield* desk.stroke(loop(600, 390, 72, 46, 5), 420);
  yield* desk.wait(300);
  const box = [
    [704, 196],
    [782, 193],
    [858, 197],
    [862, 199],
    [864, 240],
    [861, 280],
    [858, 283],
  ];
  box.push([782, 281], [707, 284], [703, 281], [701, 240], [704, 194]);
  yield* desk.stroke(curve(box), 460);
  yield* desk.write(handwriting("cache", 724, 220, 38, 11));
  yield* desk.wait(250);
  yield* desk.stroke(
    curve([
      [664, 346],
      [668, 312],
      [676, 276],
      [694, 248],
    ]),
    300,
  );
  yield* desk.stroke(
    curve([
      [669, 254],
      [695, 246],
      [695, 246],
      [698, 272],
    ]),
    240,
  );
  yield* desk.wait(250);
  yield* desk.write(handwriting("most reads", 884, 194, 32, 19));
  yield* desk.write(handwriting("stop here", 892, 238, 32, 27));
  yield* desk.move(900, 440);
  yield* desk.wait(2600);
}
sketch.pages = ["github-window", "github-design"];

/**
 * Share your screen: the laser follows a chart from Our World in Data in a Google Meet call.
 * The call is a drawing of Meet's screen, and the people in it are made up.
 */
function* share(stage) {
  const people = [
    ["Ananya Rao", "#7b4fc9", "#3a2c55"],
    ["Tom Becker", "#0b7a75", "#173f3e"],
    ["Mei Tanaka", "#c2562d", "#53301f"],
  ];
  const glyph = (name) => `<svg><use href="#meet-${name}"/></svg>`;
  const call = html(`<div class="meet">${meetIcons}<div class="shared"></div>
    <div class="people">${people
      .map(
        ([name, color, room]) => `<div class="person" style="--color:${color};--room:${room}">
          <b>${name[0]}</b><span>${name}</span><em>${glyph("mic_off")}<i></i><i></i><i></i></em></div>`,
      )
      .join("")}</div>
    <div class="spoken"><b></b><p><strong></strong><span></span></p></div>
    <footer><p>2:32 PM<i></i>Research catch-up</p>
      <nav><span class="split"><u></u>${glyph("mic")}</span><span class="split"><u></u>${glyph("videocam")}</span>
        <span>${glyph("computer_arrow_up")}</span><span>${glyph("mood")}</span>
        <span class="on">${glyph("closed_caption")}</span><span>${glyph("back_hand")}</span>
        <span class="thin">${glyph("more_vert")}</span><span class="leave">${glyph("call_end")}</span></nav>
      <div>${glyph("info")}<span>${glyph("group")}<sup>4</sup></span>${glyph("chat")}${glyph("category")}${glyph("lock_person")}</div>
    </footer></div>`);
  stage.append(call);
  const desk = new Desktop(call.querySelector(".shared"), "owid");
  desk.show("chart");
  const tiles = [...call.querySelectorAll(".person")];
  let speaker = 0;
  const say = (who, text) => {
    speaker = who;
    const [name, color] = people[who];
    const avatar = call.querySelector(".spoken b");
    avatar.textContent = name[0];
    avatar.style.background = color;
    call.querySelector(".spoken strong").textContent = name;
    call.querySelector(".spoken span").textContent = text;
  };
  desk.tick = (now) => {
    for (const [i, tile] of tiles.entries()) {
      tile.classList.toggle("speaking", i === speaker);
      for (const [k, bar] of tile.querySelectorAll("i").entries())
        bar.style.height =
          Math.round(4 + (k === 1 ? 9 : 5) * Math.abs(Math.sin(now / 150 + k))) + "px";
    }
  };
  say(0, "Have a look at South Asia.");
  desk.at = { x: 430, y: 480 };
  yield* desk.wait(900);
  yield* desk.pick("laser");
  say(0, "It climbs slowly until 2018,");
  const line = [
    [77, 459],
    [196, 449],
    [290, 437],
    [387, 418],
    [412, 398],
    [436, 369],
    [483, 343],
    [554, 314],
  ].map(([x, y]) => [x, y + TOP + 4]);
  const path = curve(line);
  const bend = path.findIndex(([x]) => x > 387);
  yield* desk.stroke(path.slice(0, bend), 190);
  say(0, "and then it takes off, to nearly 70 percent.");
  yield* desk.stroke(path.slice(bend - 1), 170);
  yield* desk.wait(250);
  yield* desk.stroke(loop(622, 415, 52, 15, 4), 230);
  yield* desk.wait(1300);
  say(1, "Wow, and that's in just seven years.");
  yield* desk.move(700, 500);
  yield* desk.wait(3000);
}
share.pages = ["owid-window", "owid-chart"];

/** Stay in the flow: the pen asks a question and the mouse answers it in the page below. */
function* flow(stage) {
  const pen = "Pen draws on top";
  const mouse = "Mouse works in the page";
  const desk = new Desktop(stage, "tf", { color: "#EF4444" });
  desk.show("start");
  desk.use("mouse", mouse);
  desk.at = { x: 900, y: 480 };
  yield* desk.wait(500);
  yield* desk.move(560, 420);
  yield* desk.wait(400);
  desk.at = { x: 610, y: 380 };
  desk.use("pen", pen);
  yield* desk.wait(600);
  yield* desk.stroke(loop(653, 329, 47, 15, 6), 260);
  yield* desk.write(handwriting("add 1?", 474, 290, 34, 15));
  yield* desk.wait(700);
  desk.use("mouse", mouse);
  yield* desk.press(637, 302);
  desk.show("added");
  yield* desk.wait(800);
  yield* desk.press(133, 155);
  for (const [i, run] of runs.entries()) {
    desk.show(run);
    if (i === 6) yield* desk.move(330, 215);
    else yield* desk.wait(100);
  }
  yield* desk.wait(1800);
}
flow.pages = ["tf-window", ...["start", "added", ...runs].map((state) => "tf-" + state)];

export const scenes = { lesson, sketch, share, flow };
