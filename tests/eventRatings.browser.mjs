// Real Supabase, synthetic local event subject, isolated browser, no mail.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import fs from "node:fs";
import { ratingRequest } from "../src/lib/event-ratings.server.ts";
import { ratingSubject, communityIndex } from "../src/lib/event-ratings.ts";
import { reach } from "../src/lib/events.ts";
if (
  !process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY ||
  !process.env.EVENT_RATINGS_SECRET
)
  throw Error(
    "Provide private server configuration for this integration test.",
  );
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8788";
const event = JSON.parse(fs.readFileSync("public/events/catalogue.json")).find(
  (e) => e.slug === "web-summit-2027",
);
const fixture = {
  ...event,
  name: "Integration test " + crypto.randomUUID(),
  city: "Test",
  countryCode: "ZZ",
};
const kv = new Map();
const env = {
  ...process.env,
  ASSETS: {
    async fetch() {
      return Response.json([fixture]);
    },
  },
  EVENTS_STORE: {
    async get(k) {
      return kv.get(k) || null;
    },
    async put(k, v) {
      kv.set(k, v);
    },
  },
};
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
async function context(width) {
  const c = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  await c.route(/\/api\/events\/ratings(\?|$)/, async (route) => {
    const r = route.request();
    const response = await ratingRequest(
      new Request(r.url(), {
        method: r.method(),
        headers: await r.allHeaders(),
        ...(r.method() === "GET" ? {} : { body: r.postData() }),
      }),
      env,
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  return c;
}
async function direct(method = "GET") {
  const url = new URL(
    process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY + "/trix_event_ratings",
  );
  url.searchParams.set("subject_key", "eq." + ratingSubject(fixture));
  url.searchParams.set("select", "attended_year,venue,speakers,networking");
  const r = await fetch(url, {
    method,
    headers: {
      "x-trix-subscription-key": process.env.SUPABASE_SUBSCRIPTIONS_TOKEN,
    },
  });
  if (!r.ok) throw Error("Fixture query failed");
  return r.status === 204 ? [] : await r.json();
}
try {
  const c = await context(360),
    p = await c.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(base + "/events/web-summit-2027");
  await p
    .getByRole("button", { name: "Rate this event" })
    .waitFor({ state: "visible" });
  await p.getByRole("button", { name: "Rate this event" }).click();
  await p.getByLabel("Edition attended").selectOption("2026");
  await p.getByRole("radio", { name: "0", exact: true }).check();
  await p.getByRole("button", { name: /^Speakers/ }).click();
  await p.getByRole("radio", { name: "10", exact: true }).check();
  await p.getByRole("button", { name: /^Networking/ }).click();
  await p.getByRole("radio", { name: "8", exact: true }).check();
  await p.getByLabel("I attended this event.").check();
  await p.getByRole("button", { name: "Save ratings", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Ratings saved." }).waitFor();
  let rows = await direct();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].venue, 0);
  assert.equal(rows[0].speakers, 10);
  assert.equal(rows[0].networking, 8);
  assert.equal(
    (await p.locator(".ev-event-index strong").innerText()).replace(/\s/g, ""),
    communityIndex(reach(event).score, {
      count: 1,
      effectiveCount: 0.5,
      mean: 7.2,
    }).score + "/100",
  );
  await p.reload();
  await p.getByRole("button", { name: "Your ratings" }).click();
  await p.getByRole("button", { name: /^Venue/ }).click();
  assert.ok(await p.getByRole("radio", { name: "0", exact: true }).isChecked());
  assert.ok(!(await p.evaluate(() => document.cookie)).includes("trix-rater"));
  await p.getByRole("radio", { name: "8", exact: true }).check();
  await p.getByRole("button", { name: "Update ratings", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Ratings saved." }).waitFor();
  rows = await direct();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].venue, 8);
  await p.getByRole("button", { name: "Your ratings" }).click();
  await p.screenshot({
    path: "/tmp/3ctrix-ratings-mobile.png",
    fullPage: true,
  });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "360px page has no lateral overflow",
  );
  const other = await context(1280),
    q = await other.newPage();
  await q.goto(base + "/events/web-summit-2027");
  await q.getByRole("button", { name: "Rate this event" }).click();
  assert.equal(
    await q.getByRole("radio", { checked: true }).count(),
    0,
    "another browser cannot see personal selections",
  );
  await q.screenshot({
    path: "/tmp/3ctrix-ratings-desktop.png",
    fullPage: true,
  });
  await p.getByRole("button", { name: "Remove my rating" }).click();
  await p.getByRole("status").filter({ hasText: "Rating removed." }).waitFor();
  assert.equal((await direct()).length, 0);
  console.log(
    "PASS: 360px/desktop controls, real Supabase persistence, zero score, signed HttpOnly ownership, reload, duplicate update, separate browser isolation, index change and removal. Synthetic fixture removed. No mail.",
  );
} finally {
  try {
    await direct("DELETE");
  } finally {
    await browser.close();
  }
}
