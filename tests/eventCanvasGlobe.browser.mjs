import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://localhost:8797";
const output = process.env.EVENTS_TEST_OUTPUT || "/tmp/3ctrix-native-globe";
await fs.mkdir(output, { recursive: true });
// Reproduce unavailable WebGL, without enabling a software WebGL workaround.
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-webgl"],
});
const report = [];
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      ...(mobile
        ? devices["Pixel 7"]
        : { viewport: { width: 1280, height: 900 } }),
      ignoreHTTPSErrors: process.env.EVENTS_TEST_IGNORE_TLS_ERRORS === "1",
    });
    await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: null } }),
    );
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: true });
    });
    const page = await context.newPage(),
      errors = [];
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/events?view=map");
    await page
      .locator('.ev-globe[data-renderer="canvas"] .ev-globe-native canvas')
      .waitFor();
    await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
    const surface = page.locator(".ev-globe-native");
    await surface.scrollIntoViewIfNeeded();
    const colors = await surface.locator("canvas").evaluate((canvas) => {
      const { data } = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height),
        colors = new Set();
      for (let i = 0; i < data.length; i += 160)
        if (data[i + 3]) colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      return colors.size;
    });
    assert.ok(
      colors > 10,
      "The globe must be visibly painted, not just an empty canvas",
    );
    const labels = surface.locator(".ev-map-labels");
    await labels.locator("button").first().waitFor();
    const before = await labels.innerHTML(),
      box = await labels.locator("button").first().boundingBox();
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [start],
      });
      for (let i = 1; i <= 12; i++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: start.x - (100 * i) / 12, y: start.y + (40 * i) / 12 },
          ],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x - 100, start.y + 40, { steps: 12 });
      await page.mouse.up();
    }
    await page.waitForFunction(
      (text) =>
        document.querySelector(".ev-globe-native .ev-map-labels").innerHTML !==
        text,
      before,
    );
    assert.equal(await page.locator(".ev-map-popup").count(), 0);
    await page
      .getByRole("button", { name: "Reset globe", exact: true })
      .click();
    const beforeZoom = await labels.innerHTML();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.waitForFunction(
      (text) =>
        document.querySelector(".ev-globe-native .ev-map-labels").innerHTML !==
        text,
      beforeZoom,
    );
    if (mobile) {
      const cdp = await context.newCDPSession(page),
        rect = await surface.boundingBox();
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height * 0.42;
      const beforePinch = await labels.innerHTML();
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [
          { id: 0, x: x - 30, y },
          { id: 1, x: x + 30, y },
        ],
      });
      for (let i = 1; i <= 10; i++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { id: 0, x: x - 30 - i * 5, y },
            { id: 1, x: x + 30 + i * 5, y },
          ],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForFunction(
        (text) =>
          document.querySelector(".ev-globe-native .ev-map-labels")
            .innerHTML !== text,
        beforePinch,
      );
      assert.equal(await page.locator(".ev-map-popup").count(), 0);
    }
    await page
      .getByRole("button", { name: "Reset globe", exact: true })
      .click();
    await page.locator(".ev-globe").screenshot({
      path: `${output}/no-webgl-${mobile ? "mobile" : "desktop"}.png`,
    });
    const select = page.getByRole("combobox", { name: "Map location" });
    const london = await select
      .locator("option")
      .evaluateAll(
        (options) => options.find((o) => o.value.startsWith("London,"))?.value,
      );
    assert.ok(london);
    await select.selectOption(london);
    await page.locator(".ev-map-popup-list button").first().waitFor();
    const title = await page
      .locator(".ev-map-popup-list button strong")
      .first()
      .innerText();
    await page.locator(".ev-map-popup-list button").first().click();
    await page.waitForURL(/\/events\/[a-z0-9-]+/);
    assert.equal(
      await page.getByRole("heading", { level: 1 }).innerText(),
      title,
    );
    const help = page.locator(".ev-app-help");
    await help.locator("summary").click();
    assert.match(
      await help.innerText(),
      mobile ? /App info.*Uninstall/ : /installed Atlas app’s menu.*Uninstall/,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Install Atlas", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const helpBox = await help.locator("p").boundingBox();
    assert.ok(
      helpBox.x >= 0 && helpBox.x + helpBox.width <= page.viewportSize().width,
      "Uninstall help must stay inside the screen",
    );
    assert.deepEqual(errors, []);
    report.push({
      mobile,
      webGLDisabled: true,
      paintedGlobe: true,
      rotation: true,
      zoom: true,
      pinch: mobile,
      eventLinks: true,
      installedAppHelp: true,
      noOverflow: true,
    });
    console.log(JSON.stringify(report.at(-1)));
    await context.close();
  }
  await fs.writeFile(
    output + "/browser-report.json",
    JSON.stringify(report, null, 2),
  );
} finally {
  await browser.close();
}
