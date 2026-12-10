const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000";
const out = "/tmp/3ctrix-events-qa";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/events?page=2");
    await page.locator(".ev-row").first().waitFor();
    assert.match(await page.locator(".ev-pagination").innerText(), /31–60/);
    assert.equal(new URL(page.url()).searchParams.get("page"), "2");
    const first = await page.locator(".ev-row").first().innerText();
    await page.reload();
    await page.locator(".ev-row").first().waitFor();
    assert.equal(await page.locator(".ev-row").first().innerText(), first);
    const hero = await page.locator(".ev-hero-stat>b").innerText(),
      result = await page.locator(".ev-results-heading>span").innerText();
    assert.equal(result, hero + " events");
    const counts = await page
      .locator(".ev-date-coverage button")
      .allInnerTexts();
    assert.equal(
      counts.reduce(
        (sum, text) =>
          sum + Number(text.match(/[\d,]+/)[0].replaceAll(",", "")),
        0,
      ),
      Number(hero.replaceAll(",", "")),
    );
    await page
      .getByRole("searchbox", { name: "Search events" })
      .fill("Web Summit");
    assert.equal(await page.locator(".ev-row").count(), 8);
    assert.ok(!new URL(page.url()).searchParams.has("page"));
    await page.goto(base + "/events?period=tba&confirmed=1");
    await page.locator(".ev-row").first().waitFor();
    assert.ok(!new URL(page.url()).searchParams.has("confirmed"));
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    assert.equal(
      await page.getByLabel("Confirmed dates only").isEnabled(),
      false,
    );
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByLabel("Country", { exact: true }).selectOption("AE");
      const box = await page
        .getByLabel("Country", { exact: true })
        .boundingBox();
      assert.ok(
        box.x >= 0 && box.x + box.width <= width,
        "country selector fits " + width,
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        "no horizontal overflow at " + width,
      );
      const map = page.getByRole("button", { name: "Map", exact: true });
      assert.equal(
        await map.evaluate((e) => e.scrollHeight > e.clientHeight),
        false,
      );
    }
    await page.screenshot({ path: path.join(out, "mobile-filters-audit.png") });
    await page.goto(base + "/events?event=xl-895");
    await page.locator("#ev-detail-title").waitFor({ state: "visible" });
    assert.match(
      await page.locator(".ev-practical").innerText(),
      /Palais des Festivals/,
    );
    assert.match(await page.locator(".ev-practical").innerText(), /590/);
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download .ics", exact: true })
      .click();
    const file = await download;
    const ics = fs.readFileSync(await file.path(), "utf8");
    assert.ok(ics.includes("BEGIN:VCALENDAR"));
    assert.ok(ics.includes("SUMMARY:EthCC"));
    let correction;
    await page.route("**/api/contact", (r) => {
      correction = r.request().postDataJSON();
      return r.fulfill({ json: { ok: true } });
    });
    await page
      .getByRole("button", { name: "Suggest a correction for this event" })
      .click();
    const form = page.locator(".ev-correction[open]");
    assert.equal(
      await form.getByLabel("Event", { exact: true }).inputValue(),
      "EthCC",
    );
    await form
      .getByLabel("Your email", { exact: true })
      .fill("test@example.com");
    await form
      .getByLabel("What needs correcting?")
      .fill("Please check the official venue address.");
    await form.getByRole("checkbox").check();
    await form
      .getByRole("button", { name: "Send correction", exact: true })
      .click();
    await form.getByRole("status").waitFor();
    assert.ok(correction.mensagem.includes("Event ID: xl-895"));
    await page.screenshot({ path: path.join(out, "mobile-correction.png") });
    const catalogue = await (
      await page.request.get(base + "/events/catalogue.json")
    ).json();
    const undated = catalogue.find((e) => !e.start);
    await page.goto(base + "/events?event=" + undated.id);
    await page.locator("#ev-detail-title").waitFor({ state: "visible" });
    let alert;
    await page.route("**/api/events/alerts", (r) => {
      alert = r.request().postDataJSON();
      return r.fulfill({
        json: { ok: true, message: "Check your email to confirm the alert." },
      });
    });
    await page
      .getByRole("button", {
        name: "Notify me when dates are confirmed",
        exact: true,
      })
      .click();
    const dateForm = page.locator(".ev-date-alert");
    await dateForm
      .getByLabel("Email address", { exact: true })
      .fill("test@example.com");
    await dateForm.getByRole("checkbox").check();
    await dateForm
      .getByRole("button", { name: "Request date alert", exact: true })
      .click();
    await dateForm.getByRole("status").waitFor();
    assert.equal(alert.eventId, undated.id);
    assert.equal(alert.consent, true);
    await page.screenshot({ path: path.join(out, "mobile-date-alert.png") });
    assert.deepEqual(errors, []);
    console.log(
      "PASS: shareable pagination, matching counts, date partitions, filter conflict, mobile selects, practical facts, anonymous ICS, corrections and opt-in alert UI. No real emails sent.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
