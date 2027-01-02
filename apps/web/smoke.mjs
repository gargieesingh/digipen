import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const version = process.argv[4];
assert.match(version ?? "", /^\d+\.\d+\.\d+$/, "Pass the expected version");
const browser = await chromium.launch({ executablePath: process.argv[3] });
try {
  for (const width of [1440, 768, 390, 320]) {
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
    assert.equal(await page.locator(`[href*="/releases/download/v${version}/"]`).count(), 4);
    await page.keyboard.press("Escape");
    await page.locator(".try").click();
    await page.locator("canvas").scrollIntoViewIfNeeded();
    const canvas = page.locator("canvas");
    const desktop = page.locator(".screen");
    await desktop.evaluate((img) => img.decode());
    assert.equal(await desktop.evaluate((img) => img.naturalWidth), 1672);
    const toolbar = await page.locator(".palette").boundingBox();
    const bounds = await canvas.boundingBox();
    const control = (name) => page.getByRole("button", { name, exact: true });
    const more = control("More tools");
    const secondary = async (name) => {
      if (await more.isVisible()) await more.click();
      await control(name).click();
    };
    if (width <= 390) {
      assert.ok(toolbar.height <= 42 && toolbar.width <= bounds.width);
      const pen = await control("Pen").boundingBox();
      assert.ok(pen.width >= 24 && pen.height >= 30);
      await more.click();
      assert.ok(await control("Text").isVisible());
      await page.keyboard.press("Escape");
      assert.equal(await more.getAttribute("aria-expanded"), "false");
    } else {
      assert.ok(!(await more.isVisible()));
    }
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
    await secondary("Clear all");
    await control("Drawing color").click();
    const colors = await page.locator("#colors").boundingBox();
    assert.ok(colors.x + colors.width <= bounds.x + bounds.width + 1);
    assert.ok(colors.y + colors.height <= bounds.y + bounds.height + 1);
    await page.locator("#colors button").nth(1).click();
    assert.equal(await page.locator("#colors [aria-pressed=true]").count(), 1);
    await page.locator('[aria-controls="sizes"]').click();
    await page.locator("#sizes button").last().click();
    await control("Shapes").click();
    await control("circle").click();
    assert.equal(await page.locator('[data-shape="circle"]').getAttribute("aria-pressed"), "true");
    const grip = await page.locator("#grip").boundingBox();
    await page.mouse.move(grip.x + 8, grip.y + 8);
    await page.mouse.down();
    await page.mouse.move(grip.x + 8, grip.y + 42, { steps: 4 });
    await page.mouse.up();
    assert.ok((await page.locator(".palette").boundingBox()).y > toolbar.y + 20);
    await secondary("Dock on right");
    const side = await page.locator(".palette").boundingBox();
    assert.ok(side.x + side.width <= bounds.x + bounds.width + 1 && side.height <= bounds.height);
    await secondary("Minimize toolbar");
    assert.equal(await page.locator(".palette button:visible").count(), 1);
    await control("Restore toolbar").click();
    await secondary("Dock at top");
    await secondary("Hide toolbar");
    await control("Show DigiPen").click();
    await page.locator("#reset").click();

    assert.equal(await page.locator(".showcase picture:visible").count(), 3);
    for (const button of await page.locator(".enlarge").all()) {
      await button.click();
      assert.ok(await page.locator("#preview").isVisible());
      await page.locator("#preview img").evaluate((img) => img.decode());
      await control("Close demo").click();
    }
    await control("Play demos").click();
    await control("Stop demos").click();
    await control("Play pen and mouse demo").click();
    await control("Stop pen and mouse demo").click();
    await control("Play GitHub contribution demo").click();
    const contribution = page.locator("#contribute img");
    // Wait for the picture to switch from the reduced-motion poster to the film.
    // A source change during decode() rejects the pending decode of the poster.
    await page.waitForFunction(() => {
      const img = document.querySelector("#contribute img");
      return img.currentSrc === img.src && img.complete;
    });
    await contribution.evaluate((img) => img.decode());
    assert.equal(await contribution.evaluate((img) => img.naturalWidth), 960);
    await control("Stop GitHub contribution demo").click();
    await page.locator("summary").first().click();
    assert.ok(await page.locator("details[open]").count());
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    assert.ok(await page.evaluate(() => scrollY > 0));
    await page.reload();
    await page.waitForFunction(() => scrollY === 0);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // A newly published release replaces the built-in links. Bad responses do not.
  const base = "https://github.com/gargieesingh/digipen/releases/download/";
  const names = ["a.exe", "a.deb", "a.rpm", "a.AppImage", "latest.json"];
  const release = (urls) => ({
    json: { assets: urls.map((browser_download_url) => ({ browser_download_url })) },
  });
  const live = names.map((name) => base + "v99.0.0/" + name);
  for (const [response, expected] of [
    [release(live), "v99.0.0"],
    [release(live.slice(1)), "v" + version],
    [release(live.map((url) => url.replace("github.com", "example.com"))), "v" + version],
    [{ status: 403, json: { message: "rate limited" } }, "v" + version],
  ]) {
    const page = await browser.newPage();
    await page.route("https://api.github.com/**", (route) =>
      route.fulfill({ headers: { "access-control-allow-origin": "*" }, ...response }),
    );
    const settled = page.waitForEvent("requestfinished", (r) => r.url().includes("api.github.com"));
    await page.goto(pathToFileURL(process.argv[2]).href);
    await settled;
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
    const links = await page.locator("[data-file]").evaluateAll((all) => all.map((a) => a.href));
    assert.equal(links.length, 4);
    for (const link of links) assert.ok(link.startsWith(base + expected + "/"), link);
    await page.close();
  }

  // Watch a full rotation including the frames between phrases.
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    offline: true,
    reducedMotion: "no-preference",
  });
  await page.goto(pathToFileURL(process.argv[2]).href);
  await page.evaluate(() => document.fonts.ready);
  const suffix = page.locator("h1 em");
  assert.equal((await suffix.textContent()).trim(), "your screen.");
  const original = await suffix.boundingBox();
  const center = page.viewportSize().width / 2;
  const heading = await page.locator("h1").boundingBox();
  assert.ok(Math.abs(heading.x + heading.width / 2 - center) < 1);
  for (const verb of ["Draw on", "Annotate", "Write on", "Draw on"]) {
    await page.waitForFunction(
      (expected) => {
        const text = document.querySelector(".verb").textContent.replaceAll("\u00a0", " ");
        return text === expected;
      },
      verb,
      { timeout: 8000 },
    );
    assert.deepEqual(await suffix.boundingBox(), original);
    const prefix = await page.locator(".verb").boundingBox();
    assert.ok(Math.abs(prefix.x - heading.x) < 1);
    assert.ok(Math.abs(prefix.y + prefix.height / 2 - original.y - original.height / 2) < 1);
  }
  await page.close();
} finally {
  await browser.close();
}
