import test from "node:test";
import assert from "node:assert/strict";
import { analyticsPath, analyticsDetails, sharedAtlasURL } from "../src/lib/site-analytics.ts";
import {
  collectAnalytics,
  analyticsReport,
} from "../src/lib/site-analytics.server.ts";
import { analyticsGateway } from "../supabase/functions/trix-subscriptions/analytics.mjs";
const origin = "https://3ctrix.com";
const request = (events, headers = {}, extra = {}) =>
  new Request(origin + "/api/analytics", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1.15 Mobile/15E148",
      "CF-Connecting-IP": "203.0.113.42",
      "CF-IPCountry": "PT",
      ...headers,
    },
    body: JSON.stringify({ events, ...extra }),
  });
const item = (action = "page_view", details = {}) => ({
  id: crypto.randomUUID(),
  action,
  path: "/events",
  ...details,
});
test("campaign attribution accepts only known identifiers and leaves private and external share links unchanged", () => {
  assert.deepEqual(analyticsDetails("page_view", {source:"linkedin", medium:"social", campaign:"atlas-ai-usa", email:"private@example.com"}), {source:"linkedin", medium:"social", campaign:"atlas-ai-usa"});
  for (const invalid of [{source:"private@example.com",medium:"email",campaign:"atlas-ai-usa"},{source:"linkedin",medium:"social",campaign:"private-person"}]) assert.deepEqual(analyticsDetails("page_view", invalid), {});
  const shared = new URL(sharedAtlasURL("https://3ctrix.com/events?category=AI", "whatsapp"));
  assert.equal(shared.searchParams.get("category"), "AI");
  assert.equal(shared.searchParams.get("utm_campaign"), "atlas-share");
  assert.equal(shared.searchParams.get("utm_source"), "whatsapp");
  for (const url of ["https://3ctrix.com/events/shared/private-token", "https://3ctrix.com/events/account", "https://example.com/events", "not a URL"]) assert.equal(sharedAtlasURL(url,"friends"),url);
});
test("measurement excludes private routes, query strings, tokens and arbitrary properties", () => {
  for (const path of [
    "/events/account",
    "/events/analytics",
    "/events/manage",
    "/events/plans",
    "/events/plans/token",
    "/api/events/account",
    "/events?q=secret",
    "//external.test",
    "/events/plan/token",
  ])
    assert.equal(analyticsPath(path), null, path);
  assert.equal(analyticsPath("/"), "/");
  assert.equal(
    analyticsPath("/events/web-summit-2027/"),
    "/events/web-summit-2027",
  );
  assert.deepEqual(
    analyticsDetails("search", {
      query: "person@example.com",
      results: 3,
      email: "private",
      password: "secret",
    }),
    { query: "[redacted]", results: 3 },
  );
  assert.equal(
    analyticsDetails("search", { query: "https://example.com/token" }).query,
    "[redacted]",
  );
  assert.equal(
    analyticsDetails("search", { query: "+351 910 000 000" }).query,
    "[redacted]",
  );
  assert.deepEqual(
    analyticsDetails("website", { email: "private", name: "private" }),
    {},
  );
});
test("collection respects privacy signals and bots, rejects cross-site/invalid batches and never creates cookies", async () => {
  assert.equal(
    (
      await collectAnalytics(
        request([item()], { Origin: "https://evil.test" }),
        {},
      )
    ).status,
    403,
  );
  for (const headers of [
    { DNT: "1" },
    { "Sec-GPC": "1" },
    { "User-Agent": "Googlebot" },
  ]) {
    const r = await collectAnalytics(request([item()], headers), {});
    assert.equal(r.status, 204);
    assert.equal(r.headers.get("set-cookie"), null);
  }
  const env = { SITE_ANALYTICS_SECRET: "a".repeat(43) };
  assert.equal(
    (
      await collectAnalytics(
        request(Array.from({ length: 21 }, () => item())),
        env,
      )
    ).status,
    422,
  );
  assert.equal(
    (await collectAnalytics(request([item("unknown")]), env)).status,
    422,
  );
  assert.equal(
    (
      await collectAnalytics(
        request([item("page_view", { path: "/events/account" })]),
        env,
      )
    ).status,
    422,
  );
});
test("only sanitised fields and a keyed daily estimate reach the private database", async () => {
  const calls = [],
    old = globalThis.fetch,
    counts = new Map();
  const env = {
    SITE_ANALYTICS_SECRET: "a".repeat(43),
    EVENT_RATINGS_SECRET: "b".repeat(43),
    SUPABASE_SUBSCRIPTIONS_GATEWAY:
      "https://private.example/functions/v1/trix-subscriptions",
    SUPABASE_SUBSCRIPTIONS_TOKEN: "c".repeat(43),
    EVENTS_STORE: {
      get: async (k) => counts.get(k),
      put: async (k, v) => counts.set(k, v),
    },
  };
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return Response.json(1);
  };
  try {
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await collectAnalytics(
            request(
              [
                item("search", {
                  query: "private@example.com",
                  results: 0,
                  email: "do not save",
                  password: "never",
                }),
              ],
              {},
              {
                referrer: "https://www.google.com/search?q=private@example.com",
              },
            ),
            env,
          )
        ).status,
        204,
      );
    assert.equal(calls.length, 2);
    const a = calls[0].body.rows[0],
      b = calls[1].body.rows[0];
    assert.equal(a.visitor_hash, b.visitor_hash);
    assert.match(a.visitor_hash, /^[a-f0-9]{64}$/);
    assert.equal(a.referrer, "google.com");
    assert.equal(a.country, "PT");
    assert.equal(a.device, "Mobile");
    assert.equal(a.details.query, "[redacted]");
    assert.equal(a.email, undefined);
    assert.ok(!JSON.stringify(calls).includes("203.0.113.42"));
    assert.ok(!JSON.stringify(calls).includes("private@example.com"));
    assert.ok(!JSON.stringify(calls).includes("AppleWebKit"));
    assert.ok(!JSON.stringify(calls).includes("never"));
  } finally {
    globalThis.fetch = old;
  }
});
test("anonymous callers cannot read reports or supply a forged owner identity", async () => {
  const r = await analyticsReport(
    new Request(origin + "/api/analytics/report", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        days: 7,
        user_id: "forged",
        access_token: "forged",
      }),
    }),
    {},
  );
  assert.equal(r.status, 401);
  assert.equal(r.headers.get("cache-control"), "no-store");
});
test("gateway derives the report owner from a confirmed Auth user and honours database denial", async () => {
  const calls = [];
  const transport = async (url, opts) => {
    const u = new URL(url);
    if (u.pathname === "/auth/v1/user")
      return Response.json({
        id: "verified-user",
        email_confirmed_at: "2026-12-10",
      });
    calls.push(JSON.parse(opts.body));
    return Response.json({ code: "42501" }, { status: 403 });
  };
  const r = await analyticsGateway(
    new Request("https://private.example/analytics/report", {
      method: "POST",
      body: JSON.stringify({
        days: 7,
        access_token: "member",
        p_user: "forged-owner",
      }),
    }),
    "report",
    {
      projectUrl: "https://test.supabase.co",
      projectKey: "server-only",
      transport,
    },
  );
  assert.equal(r.status, 403);
  assert.deepEqual(calls, [{ p_user: "verified-user", p_days: 7 }]);
});
