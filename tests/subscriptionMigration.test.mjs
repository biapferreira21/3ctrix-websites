import test from "node:test";
import assert from "node:assert/strict";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
test("completed migrations cannot replay KV data after an unsubscribe", async () => {
  const originalExec = cp.execFileSync,
    originalFetch = globalThis.fetch,
    originalLog = console.log;
  const oldArgs = process.argv.slice(),
    oldEnv = { ...process.env };
  const subscriptions = new Map(),
    ledger = new Map(),
    messages = [],
    deletions = [];
  const id = "00000000-0000-4000-8000-000000000001";
  const source = {
    id,
    email: "visitor@example.com",
    eventId: "__newsletter",
    name: "Newsletter",
    status: "active",
    createdAt: "2026-12-10T09:00:00Z",
    unsubscribe: "fake-test-token",
    index: "email-event:" + "a".repeat(64),
    confirmKey: "confirm:" + "b".repeat(64),
  };
  const expires = Math.floor(Date.now() / 1000) + 86400;
  try {
    cp.execFileSync = (_command, args) => {
      if (args.includes("delete"))
        deletions.push(args[args.indexOf("delete") + 1]);
      return args.includes("list")
        ? JSON.stringify([{ name: "alert:" + id, expiration: expires }])
        : JSON.stringify(source);
    };
    syncBuiltinESMExports();
    process.argv.push("--apply");
    process.env.SUBSCRIPTIONS_STORAGE = "maintenance";
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test";
    console.log = (s) => messages.push(String(s));
    globalThis.fetch = async (url, options = {}) => {
      const u = new URL(url);
      assert.equal(u.origin, "https://test.supabase.co");
      assert.equal(options.headers.apikey, "sb_secret_test");
      const map = u.pathname.endsWith("trix_subscription_migrations")
        ? ledger
        : subscriptions;
      if (!options.method || options.method === "GET")
        return Response.json([...map.values()]);
      const body = JSON.parse(options.body);
      if (options.method === "POST")
        for (const row of Array.isArray(body) ? body : [body])
          map.set(row.id, { ...row });
      else if (options.method === "PATCH")
        Object.assign(map.get("cloudflare-kv-v1"), body);
      else throw Error("unexpected-test-method");
      return new Response(null, { status: 204 });
    };
    await import("../scripts/migrate-event-subscriptions.mjs?initial-test");
    assert.equal(subscriptions.size, 1);
    assert.equal(
      new Date(subscriptions.get(id).expires_at).getTime(),
      expires * 1000,
    );
    assert.equal(subscriptions.get(id).confirmed_at, null);
    assert.ok(ledger.get("cloudflare-kv-v1").completed_at);
    subscriptions.clear(); // The subscriber cancels after the successful cutover.
    await assert.rejects(
      import("../scripts/migrate-event-subscriptions.mjs?replay-test"),
      /Refusing to replay legacy data/,
    );
    assert.equal(
      subscriptions.size,
      0,
      "replaying the old snapshot must not restore the unsubscribed person",
    );
    process.argv = [...oldArgs, "--cleanup"];
    process.env.SUBSCRIPTIONS_STORAGE = "supabase";
    const savedDigest = ledger.get("cloudflare-kv-v1").source_digest;
    ledger.get("cloudflare-kv-v1").source_digest = "f".repeat(64);
    await assert.rejects(
      import("../scripts/migrate-event-subscriptions.mjs?unsafe-cleanup"),
      /Cleanup requires/,
    );
    assert.equal(
      deletions.length,
      0,
      "an unverified snapshot cannot be deleted",
    );
    ledger.get("cloudflare-kv-v1").source_digest = savedDigest;
    await import("../scripts/migrate-event-subscriptions.mjs?verified-cleanup");
    assert.equal(deletions.length, 4);
    assert.ok(deletions.includes("alert:" + id));
    assert.ok(deletions.includes(source.confirmKey));
    assert.ok(deletions.includes(source.index));
    assert.ok(
      deletions.every((key) =>
        /^(alert|confirm|unsubscribe|email-event):/.test(key),
      ),
    );
    assert.equal(
      subscriptions.size,
      0,
      "cleanup does not restore unsubscribed records",
    );
    assert.ok(
      messages.every(
        (s) => !s.includes(source.email) && !s.includes(source.unsubscribe),
      ),
    );
  } finally {
    cp.execFileSync = originalExec;
    syncBuiltinESMExports();
    globalThis.fetch = originalFetch;
    console.log = originalLog;
    process.argv = oldArgs;
    for (const key of [
      "SUBSCRIPTIONS_STORAGE",
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]) {
      if (oldEnv[key] === undefined) delete process.env[key];
      else process.env[key] = oldEnv[key];
    }
  }
});
