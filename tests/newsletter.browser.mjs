import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import { alertRequest } from "../src/lib/event-alerts.ts";
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8788";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const records = new Map(),
  emails = [];
const env = {
  RESEND_API_KEY: "mock-only",
  ASSETS: {
    async fetch() {
      return Response.json([]);
    },
  },
  EVENTS_STORE: {
    async get(k) {
      return records.get(k) || null;
    },
    async put(k, v) {
      records.set(k, v);
    },
    async delete(k) {
      records.delete(k);
    },
    async list() {
      return { keys: [], list_complete: true };
    },
  },
};
const original = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  assert.equal(url, "https://api.resend.com/emails");
  emails.push(JSON.parse(options.body));
  return Response.json({ id: "mock-email" });
};
try {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    reducedMotion: "reduce",
    viewport: { width: 360, height: 800 },
  });
  await context.route(
    /\/api\/events\/(newsletter|alerts)(\?|$)/,
    async (route) => {
      const r = route.request(),
        request = new Request(r.url(), {
          method: r.method(),
          headers: await r.allHeaders(),
          body: r.method() === "POST" ? r.postData() : undefined,
        });
      const response = await alertRequest(
        request,
        env,
        r.url().includes("/newsletter"),
      );
      console.log(
        "Native flow:",
        r.method(),
        new URL(r.url()).pathname,
        response.status,
        "Origin:",
        request.headers.get("Origin"),
      );
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(base + "/events/web-summit-2027");
  assert.equal(
    await page
      .getByRole("button", {
        name: /correction|submit an event|update your event/i,
      })
      .count(),
    0,
  );
  await page.getByLabel("Email for event updates").fill("test@example.com");
  await page
    .locator(".ev-newsletter")
    .getByRole("checkbox")
    .check({ force: true });
  await page
    .getByRole("button", { name: "Subscribe", exact: true })
    .click({ force: true });
  await page.getByRole("heading", { name: "Check your inbox" }).waitFor();
  assert.equal(emails.length, 1);
  assert.equal(await page.locator("form").count(), 0);
  const confirm = emails[0].text.match(
    /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
  )[0];
  await page.goto(confirm.replace("https://3ctrix.com", base));
  await page
    .getByRole("heading", { name: "Confirm your newsletter subscription" })
    .waitFor();
  assert.ok(
    [...records.values()].some((x) => x.includes('"status":"pending"')),
  );
  // Reproduce a POST target that has lost its query string: the hidden action must recover it.
  await page
    .locator("form")
    .evaluate((form) => form.setAttribute("action", "/api/events/alerts"));
  await page
    .getByRole("button", { name: "Confirm subscription", exact: true })
    .click({ force: true });
  await page
    .getByRole("heading", { name: "Your newsletter subscription is active" })
    .waitFor();
  assert.ok([...records.values()].some((x) => x.includes('"status":"active"')));
  await page.reload();
  await page
    .getByRole("heading", { name: "Your subscription is already confirmed" })
    .waitFor();
  await page.goto(base + "/api/events/alerts");
  await page
    .getByRole("heading", { name: "Subscription unavailable" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "Back to events" })
      .getAttribute("href"),
    "/events#newsletter",
  );
  const unsubscribe = emails[0].text.match(
    /https:\/\/3ctrix.com\/api\/events\/alerts\?action=unsubscribe&token=[a-z0-9-]+/,
  )[0];
  await page.goto(unsubscribe.replace("https://3ctrix.com", base));
  await page
    .getByRole("button", { name: "Unsubscribe", exact: true })
    .click({ force: true });
  await page.getByRole("heading", { name: "You have unsubscribed" }).waitFor();
  assert.ok(![...records.values()].some((x) => x.includes("test@example.com")));
  assert.equal(emails.length, 1);
  console.log(
    "PASS: native mobile newsletter submission, explicit confirmation, stripped-query fallback, reload, missing-link recovery and unsubscribe without JavaScript. No real emails sent.",
  );
} finally {
  globalThis.fetch = original;
  await browser.close();
}
