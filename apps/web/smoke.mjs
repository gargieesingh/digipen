import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({ executablePath: process.argv[3] });
try {
  for (const width of [1440, 768, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      offline: true,
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(pathToFileURL(process.argv[2]).href);
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator("#linux").click();
    assert.equal(await page.locator('[href*="/releases/download/v1.0.0/"]').count(), 4);
    await page.keyboard.press("Escape");
    await page.locator(".try").click();
    await page.locator("canvas").scrollIntoViewIfNeeded();
    const canvas = page.locator("canvas");
    const desktop = page.locator(".screen");
    await desktop.evaluate((img) => img.decode());
    assert.equal(await desktop.evaluate((img) => img.naturalWidth), 1672);
    const toolbar = await page.locator(".palette").boundingBox();
    const bounds = await canvas.boundingBox();
    assert.ok(toolbar.y >= bounds.y && toolbar.y - bounds.y <= 8);
    assert.ok(Math.abs(bounds.width / bounds.height - 1672 / 941) < 0.01);

    const ink = () =>
      canvas.evaluate((c) =>
        c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some(Boolean),
      );
    const paint = async () => {
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + 50, box.y + box.height * 0.78);
      await page.mouse.down();
      await page.mouse.move(box.x + 200, box.y + box.height * 0.89, { steps: 12 });
      await page.mouse.up();
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
    };
    for (const tool of ["pen", "shape", "highlighter", "laser"]) {
      await page.locator('[data-tool="' + tool + '"]').click();
      await paint();
      assert.ok(await ink(), `${width}px ${tool} produced no ink`);
      if (tool !== "laser") await page.locator("#undo").click();
      await page.waitForFunction(() => {
        const c = document.querySelector("canvas");
        return !c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some(Boolean);
      });
    }
    await page.locator("#clear").click();
    await page.locator("#reset").click();
    await page.locator("summary").first().click();
    assert.ok(await page.locator("details[open]").count());
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
