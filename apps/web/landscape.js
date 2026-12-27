// A fixed seed keeps the ridges and tree line identical on each visit.
let seed = 45;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function ridge(points) {
  let d = "M" + points[0];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [u, v] = points[i];
    const steps = Math.ceil(Math.hypot(x - u, y - v) / 4);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      d +=
        "L" +
        Math.round(x + t * (u - x)) +
        " " +
        Math.round(y + t * (v - y) + (j === steps ? 0 : random() * 7 - 4));
    }
  }
  return d + " V400H0Z";
}
function forest(side) {
  let d = "";
  for (let x = 0; x < 1100; x += 4) {
    let weight = side === 1 ? 1 - x / 330 : (x - 840) / 260;
    if (weight < 0) continue;
    let y = 464 - weight * 65,
      h = (25 + random() * 120) * weight + 8;
    d += "M" + x + " " + y;
    for (let j = 0; j < 7; j++) {
      d +=
        "L" +
        (x - h * (0.15 - j * 0.018)) +
        " " +
        (y - (h * j) / 8) +
        "l" +
        h * 0.05 +
        " -" +
        h * 0.12;
    }
    d += "L" + x + " " + (y - h) + "l" + h * 0.16 + " " + h + "Z";
  }
  return d;
}
document.querySelector("#land").innerHTML = `
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#4185de"/><stop offset=".45" stop-color="#85c4fa"/><stop offset=".85" stop-color="#ffe4bd"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="#a3e1e5"/><stop offset="1" stop-color="#248893"/></linearGradient>
<linearGradient id="rock" x2=".32" y2="1"><stop stop-color="#2e5086"/><stop offset="1" stop-color="#829ed1"/></linearGradient>
<filter id="grain"><feTurbulence baseFrequency=".54" numOctaves="3" stitchTiles="stitch"/></filter>
<path id="cloud" d="M0 60q10-12 42-13 8-23 28-19Q97-25 143 9q14 11 15 23 23-7 37 12l65 14Z"/>
</defs>
<rect width="1100" height="360" fill="url(#sky)"/>
<circle cx="296" cy="195" r="54" fill="#fff1ae"/>
<g fill="#fffaf0"><use href="#cloud" transform="translate(-50 75)"/><use href="#cloud" transform="translate(939 49) scale(.85)"/><use href="#cloud" transform="translate(113 185) scale(.65)" opacity=".8"/><use href="#cloud" transform="translate(357 143) scale(.52)" opacity=".7"/></g>
<path fill="#a2b5d7" d="${ridge([
  [0, 180],
  [180, 241],
  [221, 224],
  [289, 259],
  [377, 198],
  [485, 251],
  [790, 277],
  [975, 184],
  [1100, 228],
])}"/>
<path fill="url(#rock)" d="${ridge([
  [0, 168],
  [74, 201],
  [116, 181],
  [209, 242],
  [253, 233],
  [332, 271],
  [423, 216],
  [451, 227],
  [529, 160],
  [571, 193],
  [608, 180],
  [677, 138],
  [701, 159],
  [727, 169],
  [797, 240],
  [834, 217],
  [895, 251],
  [1052, 157],
  [1100, 181],
])}"/>
<path fill="#34588c" d="m677 138 50 31 70 71 37-23 70 49-64 64-87-74-32-14-40-63-27 52zM529 160l42 33 37-13-84 94 22-58zM116 181l93 61-78-16z"/>
<path fill="#e1f2ff" d="M463 217l66-57 42 33 37-13 69-42 24 21 26 10 43 44-49-28 12 20-44-35-12-32-23 54-29 22 12-26-84 57 39-47-38 13-25-51-11 40-47 33 24-30zM994 191l58-34 48 24v24l-39-25 4 19-20-21-65 47 33-37Z"/>
<path fill="#fffaf0" d="M677 138l-52 56 11-18-50 21 27-20zM529 160l-27 44-37 13z"/>
<path fill="#395983" d="${ridge([
  [0, 198],
  [134, 242],
  [189, 240],
  [298, 276],
  [379, 288],
  [447, 318],
  [506, 326],
  [588, 305],
  [715, 292],
  [863, 274],
  [964, 230],
  [1100, 214],
])}"/>
<path fill="#194568" d="${ridge([
  [0, 239],
  [155, 282],
  [206, 279],
  [309, 319],
  [470, 355],
  [589, 351],
  [720, 332],
  [810, 303],
  [925, 303],
  [1100, 238],
])}"/>
<rect y="357" width="1100" height="173" fill="url(#water)"/>
<g stroke="#fff8d8" opacity=".55">${Array.from({ length: 190 }, () => `<path d="M${Math.round(random() * 1100)} ${Math.round(359 + random() * 170)}h${Math.round(random() * 65)}"/>`).join("")}</g>
<path fill="#16465a" d="M0 291Q110 344 370 370L0 404ZM1100 285Q950 343 754 382L1100 409Z"/>
<path fill="#0e3544" d="M0 390 330 460 478 530H0ZM1100 387 840 460 702 530H1100Z"/><path fill="#0e3544" d="${forest(1)} ${forest(-1)}"/>
<rect width="100%" height="100%" filter="url(#grain)" opacity=".115"/>`;
