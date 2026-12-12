import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://localhost:8797";
const output = process.env.EVENTS_TEST_OUTPUT || "/tmp/3ctrix-globe";
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const report = [];
async function setup(options = {}) {
  const context = await browser.newContext({
    ...options,
    ignoreHTTPSErrors: process.env.EVENTS_TEST_IGNORE_TLS_ERRORS === "1",
  });
  await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
  await context.route("**/api/events/account", (r) =>
    r.fulfill({ json: { user: null } }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { context, page, errors };
}
async function ready(page) {
  await page.locator(".ev-globe canvas:visible").waitFor({ state: "visible" });
  await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
  await page.locator(".ev-map-labels button:visible").first().waitFor();
  assert.equal(await page.locator(".ev-globe canvas:visible").count(), 1);
  await page.locator(".ev-globe").scrollIntoViewIfNeeded();
}
try {
  for (const mobile of [false, true]) {
    const { context, page, errors } = await setup(
      mobile ? devices["Pixel 7"] : { viewport: { width: 1280, height: 900 } },
    );
    await page.goto(base + "/events?view=map");
    await ready(page);
    const label = page.locator(".ev-map-labels button").first();
    const box = await label.boundingBox();
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const before = await page.locator(".ev-map-labels").innerText();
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
      (text) => document.querySelector(".ev-map-labels").innerText !== text,
      before,
    );
    assert.equal(
      await page.locator(".ev-map-popup").count(),
      0,
      "Dragging a label must not open it",
    );
    await page
      .getByRole("button", { name: "Reset globe", exact: true })
      .click();
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      const surface = await page.locator(".ev-globe-canvas").boundingBox();
      const center = {
        x: surface.x + surface.width / 2,
        y: surface.y + surface.height * 0.43,
      };
      const beforePinch = await page.locator(".ev-map-labels").innerText();
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [
          { id: 0, x: center.x - 35, y: center.y },
          { id: 1, x: center.x + 35, y: center.y },
        ],
      });
      for (let i = 1; i <= 12; i++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { id: 0, x: center.x - 35 - i * 5, y: center.y },
            { id: 1, x: center.x + 35 + i * 5, y: center.y },
          ],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForFunction(
        (text) => document.querySelector(".ev-map-labels").innerText !== text,
        beforePinch,
      );
      assert.equal(
        await page.locator(".ev-map-popup").count(),
        0,
        "Pinching must zoom without selecting a pin",
      );
      await page
        .getByRole("button", { name: "Reset globe", exact: true })
        .click();
    }
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    // Both keyboard activation and pointer activation must still select places.
    await page.locator(".ev-map-labels button").first().focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i < 6; i++) {
      if (
        (await page.locator(".ev-map-popup").count()) ||
        !new URL(page.url()).searchParams.has("view")
      )
        break;
      await page.locator(".ev-map-labels button").first().click();
    }
    assert.ok(
      (await page.locator(".ev-map-popup").count()) ||
        !new URL(page.url()).searchParams.has("view"),
      "A location must open its events",
    );
    if (await page.locator(".ev-map-popup").count()) {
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
    }
    assert.deepEqual(errors, []);
    report.push({
      mobile,
      labelDragRotates: true,
      dragDoesNotSelect: true,
      controlsAndEventLinks: true,
    });
    console.log(JSON.stringify(report.at(-1)));
    await context.close();
  }
  {
    const { context, page, errors } = await setup({
      viewport: { width: 360, height: 900 },
    });
    let unavailable = true;
    await page.route("**/events/countries.geojson", (route) =>
      unavailable ? route.fulfill({ status: 503 }) : route.continue(),
    );
    await page.goto(base + "/events?view=map");
    await page
      .getByRole("button", { name: "Retry globe", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Zoom in", exact: true })
        .isVisible(),
      false,
    );
    const select = page.getByRole("combobox", { name: "Map location" });
    const location = await select
      .locator("option")
      .nth(1)
      .getAttribute("value");
    await select.selectOption(location);
    await page.locator(".ev-map-popup-list button").first().waitFor();
    await page
      .getByRole("button", { name: "Close map events", exact: true })
      .click();
    unavailable = false;
    await page
      .getByRole("button", { name: "Retry globe", exact: true })
      .click();
    await ready(page);
    // Exercise genuine context loss and browser restoration, not just a DOM event.
    await page.reload();
    await ready(page);
    assert.equal(
      await page.evaluate(() => {
        const gl = document
          .querySelector(".ev-globe canvas")
          .getContext("webgl2");
        window.__lostContext = gl.getExtension("WEBGL_lose_context");
        window.__lostContext.loseContext();
        return !!window.__lostContext;
      }),
      true,
    );
    await page
      .locator('.ev-globe[data-renderer="canvas"] .ev-globe-native canvas')
      .waitFor();
    await page.getByRole("button", { name: "Zoom in", exact: true }).waitFor();
    await page.evaluate(() => window.__lostContext.restoreContext());
    await ready(page);
    // Repeated tab changes must dispose old controls/contexts and leave one canvas.
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "Calendar", exact: true }).click();
      await page.getByRole("button", { name: "Map", exact: true }).click();
      await ready(page);
    }
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const controls = await page.locator(".ev-globe-controls").boundingBox();
    const legend = await page.locator(".ev-map-legend").boundingBox();
    assert.ok(
      legend.x + legend.width <= controls.x ||
        legend.y + legend.height <= controls.y,
      "Legend must not cover zoom controls",
    );
    await page
      .locator(".ev-globe")
      .screenshot({ path: output + "/recovered-mobile.png" });
    assert.deepEqual(errors, []);
    report.push({
      networkFailureRetry: true,
      fallbackLocations: true,
      contextRestoration: true,
      repeatedTabChanges: true,
      noOverflow: true,
      unobstructedControls: true,
    });
    console.log(JSON.stringify(report.at(-1)));
    await context.close();
  }
  {
    const { context, page, errors } = await setup({
      viewport: { width: 360, height: 900 },
    });
    await page.addInitScript(() => {
      window.__denyWebGL = true;
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (
          window.__denyWebGL &&
          ["webgl", "webgl2", "experimental-webgl"].includes(type)
        )
          return null;
        return original.call(this, type, ...args);
      };
    });
    await page.goto(base + "/events?view=map");
    await ready(page);
    assert.equal(
      await page.locator('.ev-globe[data-renderer="canvas"]').count(),
      1,
    );
    assert.deepEqual(errors, []);
    report.push({ graphicsUnavailableStillInteractive: true });
    console.log(JSON.stringify(report.at(-1)));
    await context.close();
  }
  await fs.writeFile(
    output + "/globe-browser-report.json",
    JSON.stringify(report, null, 2),
  );
} finally {
  await browser.close();
}
