import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createSubscriptionGateway } from "../supabase/functions/trix-subscriptions/handler.mjs";
import { subscriptionStore } from "../src/lib/event-subscriptions.ts";
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");
const endpoint = "https://sample.supabase.co/functions/v1/trix-subscriptions";
function fixture() {
  const calls = [];
  const handler = createSubscriptionGateway({
    projectUrl: "https://sample.supabase.co",
    projectKey: "sb_secret_never_leaves_function",
    tokenHash,
    transport: async (target, options) => {
      calls.push({ target: new URL(target), options });
      return Response.json([]);
    },
  });
  const request = (path, options = {}) =>
    new Request(endpoint + "/" + path, {
      ...options,
      headers: { "x-trix-subscription-key": token, ...options.headers },
    });
  return { calls, handler, request };
}
test("subscription gateway denies missing/wrong credentials, browser origins and unrelated resources without contacting database", async () => {
  const f = fixture();
  for (const [req, status] of [
    [new Request(endpoint + "/trix_event_subscriptions"), 401],
    [
      f.request("trix_event_subscriptions", {
        headers: { "x-trix-subscription-key": "a".repeat(43) },
      }),
      401,
    ],
    [
      f.request("trix_event_subscriptions", {
        headers: { Origin: "https://3ctrix.com" },
      }),
      403,
    ],
    [f.request("profiles"), 404],
    [f.request("trix_event_subscriptions?select=*,profiles(*)"), 400],
    [f.request("trix_event_subscriptions?limit=501"), 400],
    [f.request("trix_subscription_migrations", { method: "DELETE" }), 403],
    [f.request("trix_event_rating_summary", { method: "DELETE" }), 403],
    [f.request("rpc/arbitrary_function", { method: "POST", body: "{}" }), 404],
    [f.request("rpc/trix_save_member_rating"), 405],
  ])
    assert.equal((await f.handler(req)).status, status);
  assert.equal(f.calls.length, 0);
});
test("rating gateway permits only named private rating RPCs and the aggregate view", async () => {
  const f = fixture();
  assert.equal(
    (
      await f.handler(
        f.request("rpc/trix_save_member_rating", {
          method: "POST",
          body: JSON.stringify({ p_subject: "test:pt:lisbon" }),
        }),
      )
    ).status,
    200,
  );
  assert.equal(
    f.calls[0].target.pathname,
    "/rest/v1/rpc/trix_save_member_rating",
  );
  assert.equal(
    (
      await f.handler(
        f.request("trix_event_rating_summary?order=subject_key.asc&limit=500"),
      )
    ).status,
    200,
  );
});
test("gateway forwards only private table operations and never returns project secrets or upstream errors", async () => {
  const f = fixture();
  const response = await f.handler(
    f.request("trix_event_subscriptions?status=eq.active&limit=100"),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(f.calls[0].target.pathname, "/rest/v1/trix_event_subscriptions");
  assert.equal(
    f.calls[0].options.headers.apikey,
    "sb_secret_never_leaves_function",
  );
  assert.equal(
    f.calls[0].options.headers["x-trix-subscription-key"],
    undefined,
  );
  const broken = createSubscriptionGateway({
    projectUrl: "https://sample.supabase.co",
    projectKey: "sb_secret_x",
    tokenHash,
    transport: async () =>
      new Response("personal upstream error", { status: 500 }),
  });
  const error = await broken(f.request("trix_event_subscriptions"));
  assert.equal(error.status, 503);
  assert.deepEqual(await error.json(), { ok: false });
});
test("application uses the scoped gateway credential without a project-wide service key and fails closed if incomplete", async () => {
  const f = fixture();
  const original = globalThis.fetch;
  globalThis.fetch = (url, options) => f.handler(new Request(url, options));
  try {
    const env = {
      SUBSCRIPTIONS_STORAGE: "supabase",
      SUPABASE_SUBSCRIPTIONS_GATEWAY: endpoint,
      SUPABASE_SUBSCRIPTIONS_TOKEN: token,
    };
    assert.equal(
      await subscriptionStore(env).get("00000000-0000-4000-8000-000000000001"),
      null,
    );
    assert.equal(f.calls.length, 1);
    assert.equal(
      subscriptionStore({ ...env, SUPABASE_SUBSCRIPTIONS_TOKEN: undefined }),
      null,
    );
  } finally {
    globalThis.fetch = original;
  }
});
