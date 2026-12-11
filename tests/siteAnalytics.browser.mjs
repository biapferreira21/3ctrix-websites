import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000";
const fixture = {
  days: 7,
  since: "2026-12-05",
  startedAt: "2026-12-11T12:00:00Z",
  generatedAt: "2026-12-11T12:00:00Z",
  pageviews: 100,
  visitors: 42,
  daily: Array.from({ length: 7 }, (_, i) => ({
    day: `2026-12-${String(5 + i).padStart(2, "0")}`,
    pageviews: 10 + i,
    visitors: 4 + i,
  })),
  pages: [
    { label: "/events", count: 80 },
    { label: "/", count: 20 },
  ],
  sources: [
    { label: "google.com", count: 70 },
    { label: "Direct / unknown", count: 30 },
  ],
  countries: [
    { label: "PT", count: 60 },
    { label: "GB", count: 40 },
  ],
  devices: [
    { label: "Mobile", count: 75 },
    { label: "Desktop", count: 25 },
  ],
  actions: [
    { label: "website", count: 12 },
    { label: "calendar", count: 5 },
    { label: "search", count: 10 },
    { label: "newsletter", count: 2 },
  ],
  searches: [
    { label: "Web Summit", count: 8, empty: 0 },
    { label: "No such event", count: 2, empty: 2 },
  ],
  views: [
    { label: "ranking", count: 80 },
    { label: "map", count: 20 },
  ],
  filters: [{ label: "country: PT", count: 7 }],
  events: [
    {
      id: "xl-476",
      name: "Web Summit 2027",
      slug: "web-summit-2027",
      views: 30,
      clicks: 12,
      calendar: 5,
      saves: 2,
      ratings: 1,
    },
  ],
};
const user = {
  id: "owner-fixture",
  email: "synthetic@example.invalid",
  firstName: "Studio",
  lastName: "Owner",
  profileComplete: true,
};
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
    });
    const batches = [];
    let signedIn = true,
      denied = false;
    await context.route("**/api/analytics", async (r) => {
      batches.push(JSON.parse(r.request().postData()));
      await r.fulfill({ status: 204 });
    });
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: signedIn ? user : null } }),
    );
    await context.route("**/api/events/manage", (r) =>
      r.fulfill({ json: { allowed: true } }),
    );
    await context.route("**/api/analytics/report", (r) =>
      r.fulfill(
        denied
          ? {
              status: 403,
              json: { error: "Analytics is restricted to the studio owner." },
            }
          : { json: fixture },
      ),
    );
    const catalogue = {
      events: JSON.parse(fs.readFileSync("public/events/catalogue.json", "utf8")),
      metadata: JSON.parse(fs.readFileSync("src/content/events/catalogue-meta.json", "utf8")),
    };
    await context.route("**/api/events/catalogue", (r) =>
      r.fulfill({ json: catalogue }),
    );
    await context.route("**/api/events/ratings**", (r) =>
      r.fulfill({ json: { summaries: [] } }),
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/events/analytics");
    await page.getByRole("heading", { name: "Daily traffic" }).waitFor();
    assert.equal(await page.locator(".sa-stat").count(), 5);
    assert.ok(
      (await page.locator(".sa-stat").first().innerText()).includes("42"),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: `/tmp/3ctrix-analytics-dashboard-${width}.png`,
      fullPage: true,
    });
    await page.getByLabel("Period").selectOption("30");
    await page.getByRole("heading", { name: "Daily traffic" }).waitFor();
    assert.equal(batches.length, 0, "private dashboard is not tracked");
    denied = true;
    await page.reload();
    await page.locator(".sa-dashboard .sa-error[role='alert']").waitFor();
    assert.equal(await page.locator(".sa-stat").count(), 0);
    signedIn = false;
    await page.reload();
    await page
      .getByRole("heading", { name: "For the studio owner." })
      .waitFor();
    await page.goto(base + "/events");
    await page.locator(".ev-row").first().waitFor();
    await page.waitForTimeout(1400);
    assert.equal(
      batches.flatMap((b) => b.events).filter((e) => e.action === "page_view")
        .length,
      1,
    );
    await page
      .getByRole("searchbox", { name: /Search events/ })
      .fill("Web Summit");
    await page.waitForTimeout(2000);
    await page
      .getByRole("searchbox", { name: /Search events/ })
      .fill("nonesucheventzz");
    await page.waitForTimeout(2000);
    const events = batches.flatMap((b) => b.events);
    assert.ok(
      events.some((e) => e.action === "search" && e.query === "Web Summit"),
    );
    assert.ok(
      events.some(
        (e) => e.action === "search_empty" && e.query === "nonesucheventzz",
      ),
    );
    assert.ok(events.every((e) => !e.path.includes("?")));
    assert.deepEqual(errors, []);
    const cookies = await context.cookies();
    assert.ok(!cookies.some((c) => /analytics|visitor/i.test(c.name)));
    const page2 = await context.newPage();
    await page2.addInitScript(() =>
      Object.defineProperty(navigator, "doNotTrack", { get: () => "1" }),
    );
    const previous = batches.length;
    await page2.goto(base + "/events");
    await page2.waitForTimeout(2000);
    assert.equal(batches.length, previous, "DNT suppresses browser collection");
    console.log(
      JSON.stringify({
        width,
        ownerDashboard: true,
        anonymousAndMemberDenied: true,
        trackedSearches: true,
        privatePagesExcluded: true,
        noAnalyticsCookies: true,
        noHorizontalOverflow: true,
        passed: true,
      }),
    );
    await context.close();
  }
} finally {
  await browser.close();
}
