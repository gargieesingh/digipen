// Records the demo scenes as PNG frames and turns them into the .webp files used by the site.
//
//   pnpm --filter @digipen/web dev --port 5199
//   npm install --prefix <temp folder> playwright-core@1.56.1
//   node record.mjs <chrome path> <frames folder> [scene ...]
//
// Copy this file and encode.py to the temp folder first, as the website workflow does with
// smoke.mjs. encode.py needs Python with Pillow. Run capture.mjs first.
import { chromium } from "playwright-core";
import { execFile } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const [chrome, folder, ...chosen] = process.argv.slice(2);
const names = chosen.length ? chosen : ["lesson", "sketch", "share", "flow"];
const browser = await chromium.launch({ executablePath: chrome });
try {
  await Promise.all(
    names.map(async (name) => {
      const out = `${folder}/${name}`;
      rmSync(out, { recursive: true, force: true });
      mkdirSync(out, { recursive: true });
      const page = await browser.newPage({
        viewport: { width: 1104, height: 621 },
        deviceScaleFactor: 1280 / 1104,
      });
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.goto(`http://localhost:5199/studio/index.html?record&scene=${name}`);
      await page.waitForFunction(() => window.nextFrame);
      let frame = 0;
      while (await page.evaluate(() => window.nextFrame()))
        await page.screenshot({ path: `${out}/${String(frame++).padStart(4, "0")}.png` });
      console.log(name, frame, "frames");
    }),
  );
} finally {
  await browser.close();
}
const encoder = fileURLToPath(new URL("encode.py", import.meta.url));
const encode = promisify(execFile);
for (const { stdout } of await Promise.all(
  names.map((name) => encode("python", [encoder, folder, name])),
))
  process.stdout.write(stdout);
