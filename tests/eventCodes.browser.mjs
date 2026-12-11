import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000";
const events = JSON.parse(fs.readFileSync("public/events/catalogue.json"));
const offers = {
  "legacy-3ed808c69e4b": { code: "Beatriz200", benefit: "€200 off passes", order: 0, ticketURL: "https://stablecon.com/emea-pass-types/" },
  "xl-1201": { code: "RISEOFTRIX", benefit: "10% off the regular Singularity pass", order: 1, ticketURL: "https://www.eventbrite.de/e/1992745494417/?discount=RISEOFTRIX" },
  "xl-1919": { code: "3CTrix", benefit: "5% off with code", order: 2, ticketURL: "https://www.futureproductdays.com/tickets" },
};
for (const event of events) {
  if (event.editorial?.enabled && !offers[event.id]) event.editorial.order = 3;
  if (offers[event.id]) event.editorial = { enabled: true, ambassador: true, note: "", expiresOn: "", ...offers[event.id] };
}
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
try {
  for (const width of [360, 390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce", ignoreHTTPSErrors: true });
    const errors = [];
    await context.route("**/api/events/catalogue*", (route) => route.fulfill({ json: { events, metadata: { total: events.length, snapshotAt: "2026-12-11", updatedAt: "2026-12-11" } } }));
    await context.route("**/api/events/ratings", (route) => route.fulfill({ json: { summaries: {} } }));
    await context.route("**/api/events/account", (route) => route.fulfill({ json: { user: null } }));
    await context.route("**/api/events/metrics", (route) => route.fulfill({ status: 204 }));
    await context.route("**/api/analytics", (route) => route.fulfill({ status: 204 }));
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/events");
    const codes = page.locator(".ev-codes");
    await codes.waitFor({ timeout: 10000 }).catch(async (error) => {
      console.error(JSON.stringify({ errors, offers: events.filter((e) => e.editorial?.enabled).length, body: (await page.locator("body").innerText()).slice(0, 900) }));
      throw error;
    });
    assert.ok((await codes.boundingBox()).height <= 60, "Closed section stays compact");
    assert.equal(await codes.locator("li").count(), 0, "Offer rows render only when expanded");
    const ranking = await page.locator(".ev-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("href")));
    await codes.locator("summary").click();
    await codes.locator("li").first().waitFor();
    assert.match(await codes.locator("li").first().innerText(), /Stablecon/);
    for (const code of ["Beatriz200", "RISEOFTRIX", "3CTrix"]) {
      await codes.getByRole("button", { name: "Copy code " + code, exact: true }).click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code);
    }
    assert.equal(await codes.locator(".ev-affiliate-disclosure").count(), 0);
    const rise = codes.locator("li").filter({ hasText: "RISEOFTRIX" });
    assert.match(await rise.innerText(), /regular Singularity pass/);
    assert.ok((await rise.getByRole("link", { name: "Tickets", exact: true }).getAttribute("href")).includes("discount=RISEOFTRIX"));
    assert.deepEqual(await page.locator(".ev-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("href"))), ranking, "Codes do not reorder the leaderboard");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `/tmp/3ctrix-codes-${width}.png`, fullPage: true });
    await codes.locator("summary").click();
    await codes.locator("li").first().waitFor({ state: "detached" });
    assert.equal(await codes.locator("li").count(), 0);
    await page.getByRole("button", { name: "3C Trix picks", exact: true }).click();
    await page.locator(".ev-pick-card").first().waitFor();
    assert.match(await page.locator(".ev-pick-card").first().innerText(), /Stablecon/);
    assert.equal(await page.locator(".ev-pick-card .ev-affiliate-disclosure").count(), 0);
    assert.equal(await page.locator(".ev-codes").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(JSON.stringify({ width, compact: true, clipboard: true, commissionHidden: true, rankingUnchanged: true }));
  }
  // A larger future catalogue remains bounded and searchable, even for long codes.
  const context = await browser.newContext({ viewport: { width: 360, height: 900 }, ignoreHTTPSErrors: true });
  const many = Array.from({ length: 40 }, (_, i) => ({ ...events.find((e) => e.id === "xl-1201"), id: "fixture-code-" + i, name: "Partner Event " + i, editorial: { enabled: true, code: "Code" + i, benefit: "10% off", expiresOn: "", order: i } }));
  await context.route("**/api/events/catalogue*", (r) => r.fulfill({ json: { events: many, metadata: { total: many.length, snapshotAt: "2026-12-11", updatedAt: "2026-12-11" } } }));
  await context.route("**/api/events/ratings", (r) => r.fulfill({ json: { summaries: {} } }));
  await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
  await context.route("**/api/events/metrics", (r) => r.fulfill({ status: 204 }));
  const page = await context.newPage();
  await page.goto(base + "/events");
  await page.locator(".ev-codes summary").click();
  const list = page.getByRole("list", { name: "Available event codes" });
  assert.ok((await list.boundingBox()).height <= 420);
  await page.getByRole("searchbox", { name: "Find an event code" }).fill("Code39");
  assert.equal(await list.locator("li").count(), 1);
  await page.getByRole("searchbox", { name: "Find an event code" }).fill("not-a-code");
  await page.getByRole("status").filter({ hasText: "No codes match" }).waitFor();
  await context.close();
  console.log(JSON.stringify({ futureOffers: 40, boundedAndSearchable: true }));
} finally { await browser.close(); }
