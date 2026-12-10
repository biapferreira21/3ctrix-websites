import test from "node:test";
import assert from "node:assert/strict";
import {
  subscriptionStore,
  subscriptionRow,
  supabaseSubscriptionStore,
} from "../src/lib/event-subscriptions.ts";
import { alertRequest, notifyConfirmedDates } from "../src/lib/event-alerts.ts";
function fixture() {
  const rows = new Map(),
    kv = new Map(),
    emails = [],
    calls = [];
  let events = [
    {
      id: "sample",
      name: "Sample event",
      start: "",
      end: "",
      dateStatus: "tba",
      website: "https://example.com",
    },
  ];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(url),
      method = options.method || "GET";
    if (u.hostname === "api.resend.com") {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: "mock-email" });
    }
    assert.equal(u.origin, "https://test.supabase.co");
    assert.equal(u.pathname, "/rest/v1/trix_event_subscriptions");
    assert.equal(options.headers.apikey, "sb_secret_test");
    assert.equal(
      options.headers.Authorization,
      undefined,
      "new secret keys use apikey, not a fake bearer JWT",
    );
    assert.ok(!u.href.includes("visitor@example.com"));
    calls.push({
      url: u,
      method,
      body: options.body && JSON.parse(options.body),
    });
    let matching = [...rows.values()]
      .filter((r) =>
        [...u.searchParams].every(([k, v]) => {
          if (["select", "limit", "order", "on_conflict", "offset"].includes(k))
            return true;
          const dot = v.indexOf("."),
            op = v.slice(0, dot),
            value = v.slice(dot + 1);
          return op === "eq"
            ? String(r[k]) === value
            : op === "gt"
              ? String(r[k]) > value
              : op === "lte"
                ? String(r[k]) <= value
                : false;
        }),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    if (method === "GET")
      return Response.json(
        matching.slice(0, Number(u.searchParams.get("limit") || 1000)),
      );
    if (method === "POST") {
      const r = JSON.parse(options.body);
      if (
        [...rows.values()].some(
          (e) => e.email_event_hash === r.email_event_hash,
        )
      )
        return Response.json([]);
      rows.set(r.id, r);
      return Response.json([{ id: r.id }], { status: 201 });
    }
    if (method === "PATCH") {
      const changes = JSON.parse(options.body);
      for (const r of matching) Object.assign(r, changes);
      return options.headers.Prefer === "return=minimal"
        ? new Response(null, { status: 204 })
        : Response.json(matching.map((r) => ({ id: r.id })));
    }
    if (method === "DELETE") {
      for (const r of matching) rows.delete(r.id);
      return new Response(null, { status: 204 });
    }
    throw Error("unexpected-test-operation");
  };
  const env = {
    SUBSCRIPTIONS_STORAGE: "supabase",
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test",
    RESEND_API_KEY: "mock-email-key",
    EVENTS_STORE: {
      async get(k) {
        return kv.get(k) || null;
      },
      async put(k, v) {
        kv.set(k, v);
      },
      async delete(k) {
        kv.delete(k);
      },
      async list() {
        return { keys: [], list_complete: true };
      },
    },
    ASSETS: {
      async fetch() {
        return Response.json(events);
      },
    },
  };
  const request = (payload) =>
    new Request("https://3ctrix.com/api/events/newsletter", {
      method: "POST",
      headers: {
        Origin: "https://3ctrix.com",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  return {
    rows,
    kv,
    emails,
    calls,
    env,
    request,
    setEvents(v) {
      events = v;
    },
    restore() {
      globalThis.fetch = original;
    },
  };
}
test("Supabase newsletter lifecycle keeps personal data out of KV and retains explicit consent and unsubscribe", async () => {
  const f = fixture();
  try {
    const body = { email: "visitor@example.com", consent: true };
    assert.equal(
      (await alertRequest(f.request(body), f.env, true)).status,
      200,
    );
    assert.equal(f.rows.size, 1);
    assert.equal(f.emails.length, 1);
    assert.equal([...f.rows.values()][0].status, "pending");
    assert.equal(
      (await alertRequest(f.request(body), f.env, true)).status,
      200,
    );
    assert.equal(f.emails.length, 1);
    const confirmation = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
    )[0];
    await alertRequest(new Request(confirmation), f.env);
    assert.equal(
      [...f.rows.values()][0].status,
      "pending",
      "GET email scanners cannot activate",
    );
    const post = () =>
      new Request(confirmation, {
        method: "POST",
        headers: { Origin: "https://3ctrix.com" },
        body: new URLSearchParams({
          action: "confirm",
          token: new URL(confirmation).searchParams.get("token"),
        }),
      });
    assert.equal((await alertRequest(post(), f.env)).status, 200);
    const r = [...f.rows.values()][0];
    assert.equal(r.status, "active");
    assert.ok(r.confirmed_at);
    await alertRequest(post(), f.env);
    await notifyConfirmedDates(f.env);
    assert.equal(
      f.emails.length,
      1,
      "date cron never sends an editorial newsletter",
    );
    assert.ok(![...f.kv.keys()].some((k) => k.startsWith("alert:")));
    assert.ok(
      ![...f.kv.values()].some((v) => v.includes("visitor@example.com")),
    );
    const unsubscribe = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=unsubscribe&token=[a-z0-9-]+/,
    )[0];
    await alertRequest(new Request(unsubscribe), f.env);
    assert.equal(f.rows.size, 1);
    await alertRequest(
      new Request(unsubscribe, {
        method: "POST",
        body: new URLSearchParams({
          action: "unsubscribe",
          token: new URL(unsubscribe).searchParams.get("token"),
        }),
      }),
      f.env,
    );
    assert.equal(f.rows.size, 0);
  } finally {
    f.restore();
  }
});
test("conditional database updates cannot recreate an unsubscribed record", async () => {
  const f = fixture();
  try {
    await alertRequest(
      f.request({ email: "visitor@example.com", consent: true }),
      f.env,
      true,
    );
    const repository = subscriptionStore(f.env),
      r = await repository.get([...f.rows.keys()][0]);
    await repository.remove(r);
    assert.equal(await repository.confirm(r, 100), false);
    await repository.notified(r, 100);
    assert.equal(f.rows.size, 0);
    assert.ok(
      f.calls
        .filter((c) => c.method === "PATCH")
        .every((c) =>
          ["eq.pending", "eq.active"].includes(
            c.url.searchParams.get("status"),
          ),
        ),
    );
  } finally {
    f.restore();
  }
});
test("database mode fails closed rather than silently putting subscribers back in KV", async () => {
  const f = fixture();
  try {
    assert.equal(
      subscriptionStore({ ...f.env, SUPABASE_SERVICE_ROLE_KEY: undefined }),
      null,
    );
    assert.equal(
      subscriptionStore({ ...f.env, SUBSCRIPTIONS_STORAGE: "maintenance" }),
      null,
    );
    assert.equal(
      subscriptionStore({ ...f.env, SUBSCRIPTIONS_STORAGE: "typo" }),
      null,
    );
    const response = await alertRequest(
      f.request({ email: "visitor@example.com", consent: true }),
      { ...f.env, SUPABASE_SERVICE_ROLE_KEY: undefined },
      true,
    );
    assert.equal(response.status, 503);
    assert.equal(f.emails.length, 0);
    assert.equal(f.kv.size, 0);
    const db = supabaseSubscriptionStore(
      "https://test.supabase.co",
      "sb_secret_test",
      async () => new Response("private failure details", { status: 500 }),
    );
    await assert.rejects(
      db.get("sample"),
      /^Error: subscription-store-unavailable$/,
    );
  } finally {
    f.restore();
  }
});
test("migration mapping preserves existing tokens, exact expiry and unknown historical confirmation time", async () => {
  const record = {
    id: crypto.randomUUID(),
    email: "visitor@example.com",
    eventId: "__newsletter",
    name: "Newsletter",
    status: "active",
    createdAt: "2026-12-10T09:00:00Z",
    unsubscribe: "existing-token",
    index: "email-event:" + "a".repeat(64),
    confirmKey: "confirm:" + "b".repeat(64),
  };
  const row = await subscriptionRow(record, "2028-12-09T12:00:00.000Z");
  assert.equal(row.email, record.email);
  assert.equal(row.id, record.id);
  assert.equal(row.status, "active");
  assert.equal(row.unsubscribe_token, "existing-token");
  assert.equal(row.confirmation_hash, "b".repeat(64));
  assert.equal(row.expires_at, "2028-12-09T12:00:00.000Z");
  assert.equal(row.confirmed_at, null);
  assert.equal(row.confirmation_expires_at, "2026-12-24T09:00:00.000Z");
});

test("Supabase date alerts notify once and retain the original unsubscribe link", async () => {
  const f = fixture();
  try {
    const request = new Request("https://3ctrix.com/api/events/alerts", {
      method: "POST",
      headers: {
        Origin: "https://3ctrix.com",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        eventId: "sample",
        email: "visitor@example.com",
        consent: true,
      }),
    });
    await alertRequest(request, f.env);
    const url = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
    )[0];
    await alertRequest(
      new Request(url, {
        method: "POST",
        body: new URLSearchParams({
          action: "confirm",
          token: new URL(url).searchParams.get("token"),
        }),
      }),
      f.env,
    );
    const date = new Date(Date.now() + 30 * 86400_000)
      .toISOString()
      .slice(0, 10);
    f.setEvents([
      {
        id: "sample",
        name: "Sample event",
        start: date,
        end: date,
        dateStatus: "confirmed",
        website: "https://example.com",
      },
    ]);
    await notifyConfirmedDates(f.env);
    assert.equal(f.emails.length, 2);
    const row = [...f.rows.values()][0];
    assert.equal(row.status, "notified");
    assert.ok(row.notified_at);
    assert.ok(
      Math.abs(
        new Date(row.expires_at).getTime() - (Date.now() + 30 * 86400_000),
      ) < 5000,
    );
    await notifyConfirmedDates(f.env);
    assert.equal(f.emails.length, 2);
    const unsubscribe = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=unsubscribe&token=[a-z0-9-]+/,
    )[0];
    await alertRequest(
      new Request(unsubscribe, {
        method: "POST",
        body: new URLSearchParams({
          action: "unsubscribe",
          token: new URL(unsubscribe).searchParams.get("token"),
        }),
      }),
      f.env,
    );
    assert.equal(f.rows.size, 0);
  } finally {
    f.restore();
  }
});
