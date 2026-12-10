// Real Supabase Auth/database, synthetic accounts, mocked email delivery only.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import {
  accountRequest,
  accountConfirmation,
} from "../src/lib/event-account.server.ts";
import { ratingRequest } from "../src/lib/event-ratings.server.ts";
import { planRequest } from "../src/lib/event-plans.server.ts";
if (
  !process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY ||
  !process.env.EVENT_RATINGS_SECRET
)
  throw Error("Provide private server configuration.");
const frontend = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8788";
const catalogue = JSON.parse(fs.readFileSync("public/events/catalogue.json"));
const one = catalogue.find((e) => e.slug === "web-summit-2027"),
  two = catalogue.find((e) => e.id === "xl-270");
const marker = crypto.randomUUID();
const fixture = [
  { ...one, name: "Integration test " + marker },
  { ...two, name: "Integration test second " + marker },
];
const emails = [],
  kv = new Map();
const env = {
  ...process.env,
  RESEND_API_KEY: "mock-only-never-send",
  ASSETS: {
    async fetch() {
      return Response.json(fixture);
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
const emailA = "integration-" + marker + "@example.invalid",
  emailB = "integration-" + crypto.randomUUID() + "@example.invalid";
const password = "Integration-" + crypto.randomUUID().replaceAll("-", "") + "!";
const nextPassword = "Updated-" + crypto.randomUUID().replaceAll("-", "") + "!";
fs.writeFileSync(
  "/tmp/3ctrix-members-browser-cleanup.sql",
  `delete from auth.sessions where user_id in(select id from auth.users where email in('${emailA}','${emailB}'));delete from auth.users where email in('${emailA}','${emailB}');`,
  { mode: 0o600 },
);
const actualFetch = globalThis.fetch;
globalThis.fetch = async (target, options) => {
  if (new URL(target).hostname === "api.resend.com") {
    emails.push(JSON.parse(options.body));
    return Response.json({ id: "mocked-email" });
  }
  return actualFetch(target, options);
};
const server = http.createServer(async (req, res) => {
  try {
    const buffers = [];
    for await (const chunk of req) buffers.push(chunk);
    const raw = Buffer.concat(buffers);
    const path = new URL(req.url, "http://127.0.0.1:8790");
    let response;
    const input = new Request(path, {
      method: req.method,
      headers: req.headers,
      ...(["GET", "HEAD"].includes(req.method) ? {} : { body: raw }),
    });
    if (path.pathname === "/api/events/account/confirm")
      response = await accountConfirmation(input, env);
    else if (path.pathname === "/api/events/account")
      response = await accountRequest(input, env);
    else if (path.pathname === "/api/events/ratings")
      response = await ratingRequest(input, env);
    else if (path.pathname === "/api/events/plans")
      response = await planRequest(input, env);
    else
      response = await actualFetch(new URL(req.url, frontend), {
        headers: req.headers,
        redirect: "manual",
      });
    const headers = {};
    for (const [k, v] of response.headers)
      if (
        ![
          "set-cookie",
          "content-encoding",
          "content-length",
          "transfer-encoding",
        ].includes(k)
      )
        headers[k] = v;
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Test bridge unavailable.");
  }
});
await new Promise((r) => server.listen(8790, "127.0.0.1", r));
const base = "http://127.0.0.1:8790";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const contexts = [];
async function context(width) {
  const c = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  contexts.push(c);
  return c;
}
async function signup(page, email, first) {
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Welcome back." });
  await d.getByRole("button", { name: "Create account", exact: true }).click();
  const form = page.locator(".ev-account-form");
  await form.getByLabel("First name", { exact: true }).fill(first);
  await form.getByLabel("Surname", { exact: true }).fill("Member");
  await form.getByLabel("Email", { exact: true }).fill(email);
  await form.getByLabel(/^Password/).fill(password);
  if (email === emailA) {
    await form.getByText("Optional details", { exact: true }).click();
    await form.getByLabel(/Phone/).fill("+351 910 000 000");
    await form.getByLabel(/Country/).fill("Portugal");
  }
  await form
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await form
    .getByRole("status")
    .filter({ hasText: "Check your email" })
    .waitFor();
  const link = emails
    .findLast((e) => e.to.includes(email))
    .text.match(
      /https:\/\/3ctrix.com\/api\/events\/account\/confirm\?[^\s]+/,
    )[0];
  assert.ok(!emails.at(-1).text.includes(password));
  await page.goto(link.replace("https://3ctrix.com", base));
  await page
    .getByRole("heading", { name: "Confirm your email", exact: true })
    .waitFor();
  assert.ok(
    !(await page.context().cookies()).some((c) => c.name === "trix-access"),
  );
  await page
    .getByRole("button", { name: "Confirm email", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Hello, " + first + ".", exact: true })
    .waitFor();
}
async function login(page, email, pass = password) {
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const form = page.locator(".ev-account-form");
  await form.getByLabel("Email", { exact: true }).fill(email);
  await form.getByLabel(/^Password/).fill(pass);
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
}
try {
  const c = await context(360),
    p = await c.newPage();
  p.setDefaultTimeout(25000);
  await p.goto(base + "/events");
  await p
    .getByRole("button", { name: "Sign in", exact: true })
    .waitFor({ state: "visible" });
  await signup(p, emailA, "Synthetic");
  let own = await p.evaluate(
    async () => await (await fetch("/api/events/account")).json(),
  );
  assert.equal(own.user.firstName, "Synthetic");
  assert.equal(own.user.lastName, "Member");
  assert.equal(own.user.phone, "+351 910 000 000");
  assert.equal(own.user.country, "Portugal");
  const memberA = own.user.id;
  assert.ok(
    (await c.cookies())
      .filter((c) => /trix-(access|refresh)/.test(c.name))
      .every((c) => c.httpOnly),
  );
  assert.ok(!(await p.evaluate(() => document.cookie)).includes("trix-access"));
  await p.goto(base + "/events/web-summit-2027");
  await p.getByRole("button", { name: "Rate this event", exact: true }).click();
  assert.equal(await p.locator(".ev-rating-topics button").count(), 8);
  assert.equal(await p.getByLabel("Edition attended").count(), 0);
  await p.getByRole("radio", { name: "0", exact: true }).check();
  await p.getByRole("button", { name: /^Speakers/ }).click();
  await p.getByRole("radio", { name: "10", exact: true }).check();
  await p.getByRole("button", { name: /^Takeaways/ }).click();
  await p.getByRole("radio", { name: "8", exact: true }).check();
  await p.getByLabel("I have attended this event.", { exact: true }).check();
  await p.getByRole("button", { name: "Save ratings", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Ratings saved." }).waitFor();
  let rating = await p.evaluate(
    async (id) => await (await fetch("/api/events/ratings?event=" + id)).json(),
    one.id,
  );
  assert.equal(rating.mine.scores.learning, 8);
  assert.equal(rating.mine.scores.venue, 0);
  assert.equal(rating.mine.year, undefined);
  assert.equal(rating.summary.count, 1);
  await p.getByRole("button", { name: "Your ratings", exact: true }).click();
  await p.screenshot({
    path: "/tmp/3ctrix-members-rating-mobile.png",
    fullPage: true,
  });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "360px detail does not overflow",
  );
  const d = await context(1280),
    second = await d.newPage();
  second.setDefaultTimeout(25000);
  await second.goto(base + "/events");
  await login(second, emailA);
  await second.goto(base + "/events/web-summit-2027");
  await second
    .getByRole("button", { name: "Your ratings", exact: true })
    .click();
  await second.getByRole("button", { name: /^Venue/ }).click();
  assert.ok(
    await second.getByRole("radio", { name: "0", exact: true }).isChecked(),
  );
  await second.getByRole("radio", { name: "8", exact: true }).check();
  await second
    .getByRole("button", { name: "Update ratings", exact: true })
    .click();
  await second
    .getByRole("status")
    .filter({ hasText: "Ratings saved." })
    .waitFor();
  rating = await second.evaluate(
    async (id) => await (await fetch("/api/events/ratings?event=" + id)).json(),
    one.id,
  );
  assert.equal(
    rating.summary.count,
    1,
    "same account on a second device cannot add another vote",
  );
  assert.equal(rating.mine.scores.venue, 8);
  await p.getByRole("button", { name: "Save to my plan", exact: true }).click();
  await p
    .getByRole("button", { name: "Saved to my plan", exact: true })
    .waitFor();
  await p.goto(base + "/events/plans");
  await p.getByRole("button", { name: "Share my plan", exact: true }).click();
  await p
    .getByRole("status")
    .filter({ hasText: "Your shared snapshot is ready" })
    .waitFor();
  const plan = await p.evaluate(
    async () => await (await fetch("/api/events/plans")).json(),
  );
  const shared = plan.shareURL;
  assert.ok(shared);
  await p.goto(base + "/events/" + two.slug);
  await p.getByRole("button", { name: "Save to my plan", exact: true }).click();
  await p
    .getByRole("button", { name: "Saved to my plan", exact: true })
    .waitFor();
  const publicContext = await context(1280),
    friend = await publicContext.newPage();
  friend.setDefaultTimeout(25000);
  await friend.goto(shared.replace("https://3ctrix.com", base));
  await friend.locator(".ev-plan-list article").first().waitFor();
  assert.equal(
    await friend.locator(".ev-plan-list article").count(),
    1,
    "private additions are not auto-published",
  );
  const friendText = await friend.locator("body").innerText();
  assert.ok(
    !friendText.includes(emailA) &&
      !friendText.includes("Synthetic") &&
      !friendText.includes(memberA),
  );
  await friend.screenshot({
    path: "/tmp/3ctrix-members-shared-plan.png",
    fullPage: true,
  });
  await p.goto(base + "/events/plans");
  await p.getByRole("button", { name: "Stop sharing", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Sharing stopped." }).waitFor();
  const revoked = await friend.request.get(
    shared
      .replace("https://3ctrix.com", base)
      .replace("/events/plans?", "/api/events/plans?"),
  );
  assert.equal(revoked.status(), 404);
  await friend.goto(base + "/events");
  await signup(friend, emailB, "Other");
  const bPlan = await friend.evaluate(
    async () => await (await fetch("/api/events/plans")).json(),
  );
  assert.deepEqual(bPlan.eventIds, []);
  const mineB = await friend.evaluate(
    async (id) => await (await fetch("/api/events/ratings?event=" + id)).json(),
    one.id,
  );
  assert.equal(mineB.mine, null);
  await friend.evaluate(
    async ({ eventId, user_id }) =>
      fetch("/api/events/ratings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, user_id }),
      }),
    { eventId: one.id, user_id: memberA },
  );
  assert.ok(
    (
      await second.evaluate(
        async (id) =>
          await (await fetch("/api/events/ratings?event=" + id)).json(),
        one.id,
      )
    ).mine,
    "another account cannot remove a review",
  );
  await p.goto(base + "/events");
  await p.screenshot({
    path: "/tmp/3ctrix-members-front-mobile.png",
    fullPage: false,
  });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "360px front page does not overflow",
  );
  await second.goto(base + "/events");
  await second.screenshot({
    path: "/tmp/3ctrix-members-front-desktop.png",
    fullPage: false,
  });
  await p.evaluate(
    async () =>
      await fetch("/api/events/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      }),
  );
  await p.reload();
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  let form = p.locator(".ev-account-form");
  await form
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await form.getByLabel("Email", { exact: true }).fill(emailA);
  await form
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await form
    .getByRole("status")
    .filter({ hasText: "password reset link" })
    .waitFor();
  const recovery = emails
    .findLast((e) => e.to.includes(emailA))
    .text.match(
      /https:\/\/3ctrix.com\/api\/events\/account\/confirm\?[^\s]+/,
    )[0];
  await p.goto(recovery.replace("https://3ctrix.com", base));
  await p.getByRole("button", { name: "Continue", exact: true }).click();
  await p
    .getByRole("dialog", { name: "Choose a new password.", exact: true })
    .waitFor();
  form = p.locator(".ev-account-form");
  await form.getByLabel(/^New password/).fill(nextPassword);
  await form
    .getByRole("button", { name: "Update password", exact: true })
    .click();
  await form
    .getByRole("status")
    .filter({ hasText: "Password updated." })
    .waitFor();
  await form.getByLabel("Email", { exact: true }).fill(emailA);
  await form.getByLabel(/^Password/).fill(nextPassword);
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  const recovered = await p.evaluate(
    async () => await (await fetch("/api/events/plans")).json(),
  );
  assert.equal(
    recovered.eventIds.length,
    2,
    "password recovery retains the plan",
  );
  assert.ok(
    !(await p.evaluate(() => JSON.stringify(localStorage))).includes(
      "access_token",
    ),
  );
  console.log(
    "PASS: real signup/confirmation/password login/recovery, required profile and optional contacts, eight criteria without year, account ownership across devices, private plans/shared snapshots/revocation, 360px/desktop layout and no real mail. Synthetic accounts queued for cleanup.",
  );
} finally {
  for (const c of contexts)
    try {
      const cs = await c.cookies();
      const access = cs.find((v) => v.name === "trix-access")?.value;
      if (access)
        await actualFetch(
          process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY + "/auth/logout",
          {
            method: "POST",
            headers: {
              "x-trix-subscription-key":
                process.env.SUPABASE_SUBSCRIPTIONS_TOKEN,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ access_token: access }),
          },
        );
    } catch {}
  await browser.close();
  await new Promise((r) => server.close(r));
  globalThis.fetch = actualFetch;
}
