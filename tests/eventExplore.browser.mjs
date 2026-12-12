import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://localhost:8797";
const output = process.env.EVENTS_TEST_OUTPUT || "/tmp/3ctrix-explore";
await fs.mkdir(output, { recursive: true });
const results = [];
for (const mode of ["webgl", "canvas", "reduced", "webgl-reduced"]) {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: [
      "--no-sandbox",
      mode.startsWith("webgl")
        ? "--enable-unsafe-swiftshader"
        : "--disable-webgl",
    ],
  });
  try {
    const mobile = !mode.startsWith("webgl");
    const context = await browser.newContext({
      viewport: { width: mobile ? 360 : 1280, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: mode.endsWith("reduced") ? "reduce" : "no-preference",
      ignoreHTTPSErrors: process.env.EVENTS_TEST_IGNORE_TLS_ERRORS === "1",
    });
    await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: null } }),
    );
    const page = await context.newPage(),
      errors = [];
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/events?category=AI&country=PT&confirmed=1", {
      waitUntil: "domcontentloaded",
    });
    const compareButton = page.locator(".ev-compare-button");
    await compareButton.click();
    const dialog = page.getByRole("dialog", { name: /Compare/ }),
      search = dialog.getByRole("searchbox", {
        name: "Add an event to compare",
      });
    await dialog.waitFor();
    assert.equal(
      await search.evaluate((el) => el === document.activeElement),
      true,
    );
    for (const query of ["Web Summit", "NVIDIA", "CES"]) {
      await search.fill(query);
      await dialog.locator(".ev-compare-suggestions button").first().click();
    }
    assert.equal(await dialog.locator(".ev-compare-card").count(), 3);
    assert.equal(await search.count(), 0);
    const scores = await dialog.locator(".ev-compare-score").allTextContents();
    assert.ok(
      scores.every(
        (value) => /^\d+\s*\/100$/.test(value) && parseInt(value) <= 100,
      ),
    );
    assert.equal(
      await dialog.getByText(/followers|organisation page/i).count(),
      0,
    );
    const removed = await dialog
      .locator(".ev-compare-card h3")
      .nth(1)
      .innerText();
    await dialog
      .getByRole("button", {
        name: `Remove ${removed} from comparison`,
        exact: true,
      })
      .click();
    assert.equal(await dialog.locator(".ev-compare-card").count(), 2);
    await search.fill("Money");
    await dialog.locator(".ev-compare-suggestions button").first().click();
    assert.equal(await dialog.locator(".ev-compare-card").count(), 3);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await dialog.screenshot({ path: `${output}/compare-${mode}.png` });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.body.style.overflow), "");
    assert.equal(
      await compareButton.evaluate((el) => el === document.activeElement),
      true,
    );
    await page
      .getByRole("button", { name: "Surprise me", exact: true })
      .click();
    const card = page.getByRole("article", {
      name: "Surprise event",
      exact: true,
    });
    await card.waitFor();
    assert.match(await card.innerText(), /Portugal/);
    assert.equal(new URL(page.url()).searchParams.get("category"), "AI");
    assert.equal(new URL(page.url()).searchParams.get("country"), "PT");
    assert.equal(new URL(page.url()).searchParams.get("view"), "map");
    await page.locator(".ev-globe canvas:visible").waitFor();
    await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
    assert.equal(
      await page.locator(".ev-globe").getAttribute("data-renderer"),
      mode.startsWith("webgl") ? "webgl" : "canvas",
    );
    // Let the visible map labels settle; read DOM positions rather than private React state.
    await page.waitForFunction(() => {
      const positions = [...document.querySelectorAll(".ev-map-labels button")]
        .map((el) => el.getAttribute("style"))
        .join("|");
      if (window.__explorePositions !== positions) {
        window.__explorePositions = positions;
        window.__exploreMoved = performance.now();
      }
      return positions && performance.now() - window.__exploreMoved > 180;
    });
    await page.screenshot({ path: `${output}/surprise-${mode}.png` });
    const first = await card.locator("h3").innerText();
    await card
      .getByRole("button", { name: "Another event", exact: true })
      .click();
    await page.waitForFunction(
      (name) =>
        document.querySelector(".ev-surprise-card h3").textContent !== name,
      first,
    );
    assert.match(await card.innerText(), /Portugal/);
    if (mode.endsWith("reduced"))
      assert.equal(
        await card.evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await compareButton.click();
    await dialog.waitFor();
    assert.equal(await dialog.locator(".ev-compare-card").count(), 3);
    const title = await dialog
      .locator(".ev-compare-card h3")
      .last()
      .innerText();
    await dialog
      .getByRole("link", { name: "View event", exact: true })
      .last()
      .click();
    await page.waitForURL(/\/events\/[a-z0-9-]+/);
    assert.equal(
      await page.getByRole("heading", { level: 1 }).innerText(),
      title,
    );
    await page.goto(base + "/events?q=zzzzz-no-such-event", {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("heading", { name: "No events found, yet.", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Surprise me", exact: true })
        .isEnabled(),
      false,
    );
    assert.deepEqual(errors, []);
    results.push({
      mode,
      compareThree: true,
      removeAndReplace: true,
      focusAndEscape: true,
      priceAndIndex: true,
      filteredSurprise: true,
      reroll: true,
      workingMap: true,
      eventLinks: true,
      noOverflow: true,
    });
    console.log(JSON.stringify(results.at(-1)));
    await context.close();
  } finally {
    await browser.close();
  }
}
await fs.writeFile(
  output + "/browser-report.json",
  JSON.stringify(results, null, 2),
);
