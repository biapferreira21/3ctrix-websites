const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000",
  out = process.env.EVENTS_SCREENSHOT_DIR || "/tmp/3ctrix-events-qa";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1512, height: 1100 },
    });
    context.setDefaultTimeout(20000);
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/events/metrics", (r) =>
      r.fulfill({ status: 204 }),
    );
    await page.goto(base + "/events");
    await page.locator(".ev-row").first().waitFor();
    assert.equal(await page.locator(".ev-row").count(), 30);
    assert.equal(await page.getByLabel("Sort events").inputValue(), "reach");
    assert.equal(await page.locator(".ev-monogram").count(), 0);
    const publicCatalogue = await (
      await page.request.get(base + "/events/catalogue.json")
    ).json();
    assert.ok(
      publicCatalogue.every(
        (e) =>
          !("followers" in e) && !e.metrics.some((m) => m.type === "linkedin"),
      ),
    );
    const scores = await page.locator(".ev-row .ev-reach b").allTextContents();
    assert.equal(scores.length, 30);
    assert.ok(scores.every((s) => /^\d+$/.test(s) && Number(s) <= 100));
    assert.ok(scores.every((s, i) => !i || Number(s) <= Number(scores[i - 1])));
    assert.equal(
      await page
        .getByLabel("Sort events")
        .locator('option[value="audience"]')
        .count(),
      0,
    );
    await page.getByLabel("Sort events").selectOption("attendance");
    await page
      .getByRole("region", { name: "Event ranking" })
      .getByText("Previous attendance", { exact: true })
      .first()
      .waitFor();
    assert.ok(
      !(
        await page.locator(".ev-row .ev-table-audience").allTextContents()
      ).some((s) => s.includes("Recorded signals")),
    );
    await page.getByLabel("Sort events").selectOption("reach");

    await page.screenshot({ path: path.join(out, "ranking.png") });
    const hero = await page.locator(".ev-hero-stat>b").innerText();
    assert.equal(
      await page.locator(".ev-results-heading>span").innerText(),
      hero + " events",
    );
    await page
      .getByRole("searchbox", { name: "Search events" })
      .fill("Web Summit");
    await page.waitForFunction(
      () => document.querySelectorAll(".ev-row").length === 9,
    );
    const href = await page.locator(".ev-row").first().getAttribute("href");
    assert.ok(href.startsWith("/events/"));
    await page.locator(".ev-row").first().click();
    await page.waitForURL(base + href);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.match(
      await page.getByRole("heading", { level: 1 }).innerText(),
      /Web Summit/,
    );
    await page.goBack();
    await page.locator(".ev-row").first().waitFor();
    assert.match(page.url(), /q=Web/);
    console.log("ranking, search and canonical event links passed");
    await page.goto(base + "/events?category=AI&country=PT");
    await page.locator(".ev-row").first().waitFor();
    assert.match(
      await page.locator(".ev-results-heading>span").innerText(),
      /14 events/,
    );
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByLabel("Region", { exact: true }).selectOption("Europe");
    await page.getByLabel("Search countries", { exact: true }).fill("port");
    assert.equal(
      await page
        .getByLabel("Country", { exact: true })
        .locator("option")
        .count(),
      2,
    );
    await page.getByLabel("Country", { exact: true }).selectOption("PT");
    assert.match(page.url(), /region=Europe/);
    await page.goto(base + "/events?page=2");
    await page.locator(".ev-row").first().waitFor();
    assert.match(await page.locator(".ev-pagination").innerText(), /31–60/);
    await page.reload();
    await page.locator(".ev-row").first().waitFor();
    assert.match(await page.locator(".ev-pagination").innerText(), /31–60/);
    await page.goto(base + "/events?view=categories");
    await page.locator(".ev-category-grid>section").first().waitFor();
    assert.equal(await page.locator(".ev-category-grid>section").count(), 7);
    await page
      .locator(".ev-category-grid section")
      .first()
      .locator("button")
      .first()
      .click();
    await page.waitForURL(/\/events\/[a-z0-9-]+/);
    console.log("filters, pagination and categories passed");
    await page.goto(base + "/events?view=calendar");
    await page.getByLabel("Jump to month").fill("2027-01");
    assert.equal(await page.locator(".ev-day").count(), 42);
    const more = page.locator(".ev-more-day").first(),
      expected = Number(
        (await more.getAttribute("aria-label")).match(/View all (\d+)/)[1],
      );
    await more.click();
    const agenda = page.locator(".ev-day-dialog[open] .ev-day-agenda>button");
    await agenda.first().waitFor();
    assert.equal(await agenda.count(), expected);
    const title = await agenda.last().locator("strong").innerText();
    await agenda.last().click();
    await page.waitForURL(/\/events\/[a-z0-9-]+/);
    assert.equal(
      await page.getByRole("heading", { level: 1 }).innerText(),
      title,
    );
    console.log("calendar overflow opens every event page");
    await page.goto(base + "/events?view=map");
    await page.locator(".ev-globe canvas").waitFor();
    await page.locator(".ev-globe-loading").waitFor({ state: "hidden" });
    assert.ok(
      await page
        .getByText("◆ Country reference only", { exact: true })
        .isVisible(),
    );
    const select = page.getByRole("combobox", { name: "Map location" });
    const reference = await select
      .locator("option")
      .evaluateAll(
        (options) =>
          options.find((o) => o.value.includes("country reference"))?.value,
      );
    assert.ok(reference);
    await select.selectOption(reference);
    await page.locator(".ev-map-popup").waitFor();
    assert.match(
      await page.locator(".ev-map-popup").innerText(),
      /approximate country reference/,
    );
    await page
      .getByRole("button", { name: "Close map events", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Reset globe", exact: true })
      .click();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.locator(".ev-map-labels>button").first().waitFor();
    await page.screenshot({ path: path.join(out, "map-clusters.png") });
    console.log("clustered globe and country-reference pins passed");
    for (const width of [320, 360, 390, 430, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        "overflow at " + width,
      );
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(base + "/events?view=calendar");
    await page.locator(".ev-weekly-list a").first().waitFor();
    assert.equal(await page.locator(".ev-calendar").isVisible(), false);
    assert.equal(await page.locator(".ev-weekly").isVisible(), true);
    const paths = await page
      .locator(".ev-weekly-list>a")
      .evaluateAll((xs) => xs.map((e) => e.getAttribute("href")));
    assert.equal(new Set(paths).size, paths.length);
    assert.ok((await page.locator(".ev-weekly").boundingBox()).y < 800);
    await page.getByRole("button", { name: "Next week", exact: true }).click();
    await page.screenshot({
      path: path.join(out, "mobile-weekly-calendar.png"),
    });
    await page.getByRole("button", { name: "Categories", exact: true }).click();
    assert.ok((await page.locator(".ev-category-grid").boundingBox()).y < 800);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({ path: path.join(out, "mobile-categories.png") });
    assert.deepEqual(errors, []);
    const fallback = await browser.newContext({
      viewport: { width: 360, height: 800 },
      reducedMotion: "reduce",
    });
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (["webgl", "webgl2", "experimental-webgl"].includes(type))
          return null;
        return original.call(this, type, ...args);
      };
    });
    const fp = await fallback.newPage();
    await fp.goto(base + "/events?view=map");
    await fp
      .locator('.ev-globe[data-renderer="canvas"] .ev-globe-native canvas')
      .waitFor();
    await fp.locator(".ev-globe-loading").waitFor({ state: "hidden" });
    assert.ok(
      await fp.getByRole("combobox", { name: "Map location" }).isVisible(),
    );
    const network = await context.newPage();
    await network.route("**/events/catalogue.json*", (r) => r.abort());
    await network.goto(base + "/events");
    await network.getByRole("alert").waitFor();
    await network.unroute("**/events/catalogue.json*");
    await network
      .getByRole("button", { name: "Try again", exact: true })
      .click();
    await network.locator(".ev-row").first().waitFor();
    console.log(
      "PASS: directory, canonical pages, search, filters, pagination, categories, calendar, globe, mobile weekly agenda, reduced-motion fallback and network recovery.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
