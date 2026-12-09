const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000";
const out =
  process.env.EVENTS_SCREENSHOT_DIR ||
  path.join(require("node:os").tmpdir(), "3ctrix-events-qa");
fs.mkdirSync(out, { recursive: true });
let browser;
(async () => {
  browser = await chromium.launch({
    executablePath: process.env.EVENTS_BROWSER_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  const context = await browser.newContext({
    viewport: { width: 1512, height: 1100 },
    deviceScaleFactor: 1,
  });
  context.setDefaultTimeout(15000);
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/events");
  await page.locator(".ev-row").first().waitFor();
  assert.match(await page.title(), /Events Explorer/);
  assert.equal(await page.locator(".ev-row").count(), 30);
  await page.screenshot({ path: path.join(out, "ranking.png") });
  console.log("ranking loaded");
  await page
    .getByRole("searchbox", { name: "Search events" })
    .fill("Web Summit");
  await page.locator(".ev-row").first().waitFor();
  const first = page.locator(".ev-row").first();
  await first.click();
  await page.locator(".ev-dialog[open]").waitFor();
  assert.match(
    await page.locator("#ev-detail-title").innerText(),
    /Web Summit/i,
  );
  assert.ok(await page.locator(".ev-description").innerText());
  assert.ok(
    await page.locator(".ev-detail-actions a").first().getAttribute("href"),
  );
  assert.ok(
    !(await page.locator(".ev-source-details").textContent()).includes(
      "Source:",
    ),
  );
  console.log("detail opened");
  const deepLink = page.url();
  assert.ok(new URL(deepLink).searchParams.get("event"));
  await page.getByRole("button", { name: "Methodology", exact: true }).click();
  assert.equal(await page.locator("dialog[open]").count(), 2);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  assert.equal(await first.evaluate((e) => document.activeElement === e), true);
  console.log("focus restored");
  const deep = await context.newPage();
  await deep.goto(deepLink);
  await deep.locator("#ev-detail-title").waitFor({ state: "visible" });
  assert.match(
    await deep.locator("#ev-detail-title").innerText(),
    /Web Summit/i,
  );
  await deep.close();
  console.log("deep link passed");
  await page
    .getByRole("searchbox", { name: "Search events" })
    .fill("nothing-will-match-this-event");
  await page.getByText("No events found, yet.").waitFor();
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await page.locator(".ev-row").first().waitFor();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Country", { exact: true }).selectOption("PT");
  assert.ok(
    (await page.locator(".ev-row").first().innerText()).includes("Portugal"),
  );
  await page.getByLabel("When", { exact: true }).selectOption("tba");
  assert.ok(
    (await page.locator(".ev-row").first().innerText()).includes(
      "to be announced",
    ),
  );
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  console.log("filters passed");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  assert.match(await page.locator(".ev-pagination").innerText(), /31–60/);
  await page.getByRole("button", { name: "Categories", exact: true }).click();
  assert.equal(await page.locator(".ev-category-grid>section").count(), 7);
  await page
    .locator(".ev-category-grid section")
    .first()
    .locator("button")
    .first()
    .click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  console.log("categories passed");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await page.getByLabel("Jump to month").fill("2027-01");
  assert.equal(await page.locator(".ev-day").count(), 42);
  const more = page.locator(".ev-more-day").first(),
    expectedCount = Number(
      (await more.getAttribute("aria-label")).match(/View all (\d+)/)[1],
    );
  await more.click();
  await page.locator(".ev-day-dialog[open]").waitFor();
  assert.equal(
    await page.locator(".ev-day-agenda>button").count(),
    expectedCount,
  );
  assert.ok(await page.locator(".ev-day-agenda>button").count());
  const lastDayEvent = page.locator(".ev-day-agenda>button").last(),
    lastTitle = await lastDayEvent.locator("strong").innerText();
  await lastDayEvent.click();
  assert.equal(await page.locator("#ev-detail-title").innerText(), lastTitle);
  await page
    .locator('.ev-dialog[aria-labelledby="ev-detail-title"][open]')
    .waitFor();
  await page.screenshot({ path: path.join(out, "event-detail.png") });
  await page.keyboard.press("Escape");
  await page.screenshot({ path: path.join(out, "calendar-all-events.png") });
  await page.getByRole("button", { name: "Close day", exact: true }).click();
  await page.screenshot({ path: path.join(out, "calendar.png") });
  console.log("calendar passed");
  await page.getByRole("button", { name: "World map", exact: true }).click();
  await page.locator(".ev-globe canvas").waitFor();
  await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
  const select = page.getByRole("combobox", { name: "Map location" });
  const place = await select.locator("option").nth(1).getAttribute("value");
  await select.selectOption(place);
  await page
    .getByRole("button", { name: "Close map events", exact: true })
    .click();
  assert.equal(
    await page.locator(".ev-map-list-heading h3").innerText(),
    place,
  );
  await page.locator(".ev-place-list>button").first().click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset globe", exact: true }).click();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.locator(".ev-map-labels>button").first().waitFor();
  const clusterLabels = page.locator(".ev-map-labels>button");
  for (let i = 0; i < (await clusterLabels.count()); i++) {
    if (Number(await clusterLabels.nth(i).locator("b").innerText()) > 1) {
      await clusterLabels.nth(i).click();
      break;
    }
  }
  await page.locator(".ev-map-popup").waitFor();
  assert.ok((await page.locator(".ev-map-popup-list>button").count()) > 1);
  await page.screenshot({ path: path.join(out, "map-zoom.png") });
  await page.locator(".ev-map-popup-list>button").last().click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Close map events", exact: true })
    .click();
  await page.getByRole("button", { name: "Reset globe", exact: true }).click();
  await page.screenshot({ path: path.join(out, "map.png") });
  console.log("map selectors passed");
  await page
    .getByRole("searchbox", { name: "Search events" })
    .fill("Web Summit");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Country", { exact: true }).selectOption("PT");
  await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
  const canvas = page.locator(".ev-globe canvas");
  await canvas.scrollIntoViewIfNeeded();
  const catalogue = await (
      await page.request.get(base + "/events/catalogue.json")
    ).json(),
    lisbon = catalogue.find(
      (e) => e.name === "Web Summit" && e.countryCode === "PT",
    ),
    THREE = require("three");
  const rect = await canvas.boundingBox(),
    camera = new THREE.PerspectiveCamera(
      36,
      rect.width / rect.height,
      0.1,
      100,
    ),
    point = (lat, lon, r) => {
      const a = (lat * Math.PI) / 180,
        b = (lon * Math.PI) / 180;
      return new THREE.Vector3(
        r * Math.cos(a) * Math.cos(b),
        r * Math.sin(a),
        -r * Math.cos(a) * Math.sin(b),
      );
    };
  camera.position.copy(point(25, 10, 5.4));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const projected = point(
      lisbon.coordinates[0],
      lisbon.coordinates[1],
      1.617,
    ).project(camera),
    x = rect.x + ((projected.x + 1) * rect.width) / 2,
    y = rect.y + ((1 - projected.y) * rect.height) / 2;
  await page.mouse.move(x, y);
  await page.locator(".ev-globe-tooltip").waitFor({ state: "visible" });
  await page.mouse.click(x, y);
  await page.locator("dialog[open]").waitFor();
  assert.equal(
    await page.locator("#ev-detail-title").innerText(),
    "Web Summit",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  console.log("map pin passed");
  for (const width of [768, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `overflow at ${width}px`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ranking", exact: true }).click();
  await page.screenshot({ path: path.join(out, "mobile-ranking.png") });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.locator(".ev-row").first().click();
  await page.locator("dialog[open]").waitFor();
  await page.screenshot({ path: path.join(out, "mobile-detail.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({ path: path.join(out, "mobile-calendar.png") });
  assert.deepEqual(errors, []);
  const fallback = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (
        type === "webgl" ||
        type === "webgl2" ||
        type === "experimental-webgl"
      )
        return null;
      return original.call(this, type, ...args);
    };
  });
  const fp = await fallback.newPage();
  await fp.goto(base + "/events?view=map");
  await fp.locator(".ev-globe-fallback").waitFor();
  const locations = fp.getByRole("combobox", { name: "Map location" });
  await locations.selectOption(
    await locations.locator("option").nth(1).getAttribute("value"),
  );
  await fp.locator(".ev-place-list>button").first().click();
  await fp.locator("dialog[open]").waitFor();
  await fp.keyboard.press("Escape");
  await fp.screenshot({ path: path.join(out, "webgl-fallback.png") });
  const network = await context.newPage();
  await network.route("**/events/catalogue.json", (r) => r.abort());
  await network.goto(base + "/events");
  await network.getByRole("alert").waitFor();
  assert.ok(
    await network
      .getByRole("button", { name: "Try again", exact: true })
      .isVisible(),
  );
  await network.unroute("**/events/catalogue.json");
  await network.getByRole("button", { name: "Try again", exact: true }).click();
  await network.locator(".ev-row").first().waitFor();
  await browser.close();
  console.log(
    "PASS: ranking, filters, details, deep links, keyboard focus, calendar, categories, WebGL map, mobile, reduced motion and failure recovery. Screenshots: " +
      out,
  );
})().catch(async (e) => {
  console.error(e);
  await browser?.close();
  process.exit(1);
});
