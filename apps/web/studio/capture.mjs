// Captures the real websites shown in the demos, in a clean guest window of Chrome.
//   node capture.mjs <chrome path> [github|wiki|owid|tf ...]
// Run it from the temp folder that has playwright-core and window.py. Copy the cap folder it
// makes to apps/web/studio/cap before recording. The window picture needs Windows.
import { chromium } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
const chrome = process.argv[2],
  root = process.cwd();
const jobs = {
  github: [
    "https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md",
    async (p, s) => {
      const image = p.locator("article img").first();
      await image.waitFor({ timeout: 25000 });
      await p.getByPlaceholder("Go to file").first().waitFor({ timeout: 15000 });
      // the same as zooming the browser out until the whole diagram fits
      await p.evaluate(() => (document.documentElement.style.zoom = "0.6"));
      await image.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await p.mouse.move(5, 300);
      await p.waitForTimeout(3000);
      await s("design");
    },
  ],
  wiki: [
    "https://en.wikipedia.org/wiki/Transformer_(deep_learning)",
    async (p, s) => {
      await p.evaluate(() =>
        scrollTo(0, document.querySelector("figure").getBoundingClientRect().top + scrollY - 62),
      );
      await p.waitForTimeout(800);
      await s("article");
      await p.locator("figure a").first().click();
      await p.waitForTimeout(6000);
      await s("viewer");
    },
  ],
  owid: [
    "https://ourworldindata.org/grapher/share-of-individuals-using-the-internet?tab=chart",
    async (p, s) => {
      await p.getByRole("button", { name: "Reject optional cookies" }).click();
      await p.waitForTimeout(1500);
      await s("chart");
    },
  ],
  tf: [
    "https://playground.tensorflow.org/",
    async (p, s) => {
      await p.waitForTimeout(5000);
      await p.evaluate(() => scrollTo(0, 128));
      const plus = p.locator(".plus-minus-neurons").nth(1).locator("button").first();
      const at = async (l) => {
        const b = await l.boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      };
      const spots = { plus: await at(plus), play: await at(p.locator("#play-pause-button")) };
      console.log(
        "tf fonts",
        await p.evaluate(() => [...document.fonts].map((f) => f.family + ":" + f.status).join()),
      );
      await s("start");
      await plus.click();
      await p.mouse.move(5, 300);
      await p.waitForTimeout(500);
      await s("added");
      await p.locator("#play-pause-button").click();
      await p.mouse.move(5, 300);
      const t = Date.now();
      for (let i = 0; i < 48; i++) await s("run" + String(i).padStart(2, "0"));
      console.log("tf", JSON.stringify(spots), Date.now() - t);
    },
  ],
};
const pick = process.argv.slice(3);
await Promise.all(
  Object.entries(jobs)
    .filter(([n]) => !pick.length || pick.includes(n))
    .map(async ([name, [url, run]], i) => {
      const port = 9400 + i,
        dir = mkdtempSync(root + "/profile-");
      const proc = spawn(chrome, [
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${dir}`,
        "--guest",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--disable-features=CalculateNativeWinOcclusion,Translate",
        "--no-first-run",
        "--no-default-browser-check",
        "--window-size=1120,630",
        "--window-position=60,60",
        "--force-device-scale-factor=1.5",
        "--lang=en-US",
        url,
      ]);
      let b;
      for (let k = 0; k < 40 && !b; k++) {
        await new Promise((r) => setTimeout(r, 400));
        b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => {});
      }
      try {
        const p =
          b
            .contexts()[0]
            .pages()
            .find((p) => p.url().startsWith("http")) ?? b.contexts()[0].pages()[0];
        await p.waitForTimeout(6000);
        await run(p, async (n) => {
          await p.screenshot({ path: `cap/${name}-${n}.png`, scale: "device" });
        });
        await p.waitForTimeout(500);
        execFileSync("python", ["window.py", proc.pid, `${root}/cap/${name}-window.png`]);
        console.log(name, await p.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]));
      } catch (e) {
        console.log(name, e.message.slice(0, 300));
      }
      await b.close();
      proc.kill();
    }),
);
process.exit(0);
