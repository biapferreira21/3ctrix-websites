import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  eventRow,
  importRow,
  publicEvent,
} from "../supabase/functions/trix-subscriptions/catalogue-model.mjs";
import { catalogueGateway } from "../supabase/functions/trix-subscriptions/catalogue.mjs";
import { ratingSubject } from "../src/lib/event-ratings.ts";
import { parseCSV, importEvents } from "../src/lib/event-import.ts";
import {
  liveCatalogue,
  clearLiveCatalogue,
} from "../src/lib/event-catalogue-live.server.ts";
const original = JSON.parse(fs.readFileSync("public/events/catalogue.json"));
const owner = "00000000-0000-4000-8000-000000000001",
  reader = "00000000-0000-4000-8000-000000000002";
function fixture() {
  const rows = new Map(),
    ledger = [],
    calls = [];
  const transport = async (target, options = {}) => {
    const u = new URL(target),
      body = options.body ? JSON.parse(options.body) : {},
      method = options.method || "GET";
    calls.push({ path: u.pathname, body, method });
    if (u.pathname === "/auth/v1/user") {
      const token = options.headers.Authorization?.replace("Bearer ", "");
      if (!["owner", "reader", "unconfirmed"].includes(token))
        return Response.json({}, { status: 401 });
      return Response.json({
        id: token === "owner" ? owner : reader,
        email: "private@example.invalid",
        email_confirmed_at: token === "unconfirmed" ? null : "2026-12-10",
        user_metadata: { is_admin: true },
      });
    }
    if (u.pathname === "/rest/v1/trix_event_admins")
      return Response.json(
        u.searchParams.get("user_id") === "eq." + owner
          ? [{ user_id: owner }]
          : [],
      );
    if (u.pathname === "/rest/v1/rpc/trix_read_event_catalogue")
      return Response.json({
        ready: true,
        revision: rows.size,
        updatedAt: "2026-12-10T12:00:00Z",
        snapshotAt: "2026-12-09",
        rows: [...rows.values()].filter((r) => r.status === "published"),
      });
    if (u.pathname === "/rest/v1/trix_events")
      return Response.json(
        [...rows.values()].filter(
          (r) =>
            !u.searchParams.get("id") ||
            u.searchParams.get("id") === "eq." + r.id,
        ),
      );
    if (u.pathname === "/rest/v1/rpc/trix_save_catalogue_event") {
      assert.equal(body.p_user, owner);
      const previous = rows.get(body.p_record.id);
      if (previous && previous.revision !== body.p_revision)
        return Response.json({ code: "40001" }, { status: 409 });
      const r = {
        ...body.p_record,
        revision: (previous?.revision || 0) + 1,
        updated_at: "2026-12-10T12:00:00Z",
      };
      rows.set(r.id, r);
      return Response.json(r);
    }
    if (u.pathname === "/rest/v1/trix_event_catalogue_imports")
      return Response.json(ledger);
    throw Error("Unexpected resource: " + u.pathname);
  };
  const call = (path, body, method = "POST") =>
    catalogueGateway(
      new Request("https://private.gateway/" + path, {
        method,
        body: method === "GET" ? undefined : JSON.stringify(body),
      }),
      path,
      {
        projectUrl: "https://test.supabase.co",
        projectKey: "sb_secret_only_in_edge",
        transport,
      },
    );
  return { rows, ledger, calls, call };
}
test("all migrated IDs, slugs, dates, locations and index scores survive public projection, with private audience data excluded", () => {
  for (const source of original) {
    const row = importRow(source),
      e = publicEvent({ ...row, revision: 1, updated_at: row.updated_at });
    for (const key of ["id", "slug", "name", "start", "end", "city", "country"])
      assert.equal(
        e[key],
        ["city", "country"].includes(key) ? source[key] || "TBA" : source[key],
        source.id + " " + key,
      );
    assert.deepEqual(e.coordinates, source.coordinates);
    assert.deepEqual(e.topics, source.topics);
    assert.deepEqual(e.reachIndex, source.reachIndex);
    assert.equal(ratingSubject(e), ratingSubject(source));
    assert.equal(e.followers, undefined);
    assert.equal(e.notes, "");
    assert.ok(e.metrics.every((m) => m.type !== "linkedin"));
  }
});
test("explicit public field projection excludes unexpected private fields, notes and unsafe links", () => {
  const row = importRow(original[0]);
  row.data = {
    ...row.data,
    followers: 12345,
    access_token: "secret",
    originalNotes: "Private verification",
    notes: "private",
    details: { venueName: "Hall", ticketURL: "javascript:alert(1)" },
    socials: { X: "javascript:alert(1)" },
  };
  const e = publicEvent(row);
  assert.ok(!JSON.stringify(e).includes("12345"));
  assert.ok(!JSON.stringify(e).includes("secret"));
  assert.equal(e.details.ticketURL, undefined);
  assert.deepEqual(e.socials, {});
});
test("readers and unconfirmed accounts cannot write or grant themselves access using metadata or a forged user ID", async () => {
  const f = fixture();
  for (const access_token of ["reader", "unconfirmed", "invalid"]) {
    const r = await f.call("catalogue/manage", {
      action: "save",
      access_token,
      user_id: owner,
      event: { name: "Forbidden", topics: ["AI"] },
    });
    assert.ok([401, 403].includes(r.status));
  }
  assert.equal(f.rows.size, 0);
});
test("owner can create draft, publish and edit without changing permanent links; drafts stay out of public reads", async () => {
  const f = fixture();
  let r = await f.call("catalogue/manage", {
    action: "save",
    access_token: "owner",
    event: {
      name: "A new event",
      topics: ["AI"],
      start: "2027-03-10",
      status: "draft",
    },
  });
  assert.equal(r.status, 200);
  let e = (await r.json()).event;
  assert.equal(
    (await (await f.call("catalogue", null, "GET")).json()).events.length,
    0,
  );
  r = await f.call("catalogue/manage", {
    action: "save",
    access_token: "owner",
    event: { ...e, status: "published" },
  });
  assert.equal(r.status, 200);
  e = (await r.json()).event;
  let snapshot = await (await f.call("catalogue", null, "GET")).json();
  assert.equal(snapshot.events.length, 1);
  const url = e.slug,
    id = e.id;
  r = await f.call("catalogue/manage", {
    action: "save",
    access_token: "owner",
    event: { ...e, name: "Changed event", description: "New public content" },
  });
  e = (await r.json()).event;
  assert.equal(e.slug, url);
  assert.equal(e.id, id);
  assert.equal(e.name, "Changed event");
  assert.equal(e.revision, 3);
  r = await f.call("catalogue/manage", {
    action: "save",
    access_token: "owner",
    event: { ...e, revision: 1 },
  });
  assert.equal(r.status, 409);
});
test("completed one-shot migration cannot overwrite a live catalogue", async () => {
  const f = fixture();
  f.ledger.push({ completed_at: "2026-12-10", digest: "a".repeat(64) });
  const r = await f.call("catalogue/seed", {
    phase: "batch",
    digest: "a".repeat(64),
    rows: [],
    internal: [],
  });
  assert.equal(r.status, 409);
  assert.equal(f.calls.filter((c) => c.method !== "GET").length, 0);
});
test("CSV import handles Excel delimiters, quoted commas, dates and category aliases as plain data", () => {
  const rows = parseCSV(
    '\uFEFFNome;Cidade;Pais;Data inicio;Data fim;Categorias;Website;Description\r\n"A conference, with commas";Lisboa;Portugal;10/03/2027;11/03/2027;IA;https://example.com;"Line one\nLine two"',
  );
  const e = importEvents(rows)[0];
  assert.equal(e.name, "A conference, with commas");
  assert.equal(e.start, "2027-03-10");
  assert.equal(e.end, "2027-03-11");
  assert.deepEqual(e.topics, ["AI"]);
  assert.equal(e.description, "Line one\nLine two");
  assert.throws(() => parseCSV('Name\n"unfinished'));
});
test("live catalogue reads the database and fails closed on outage rather than using a frozen file", async () => {
  const originalFetch = globalThis.fetch;
  clearLiveCatalogue();
  let calls = 0;
  const env = {
    SUPABASE_SUBSCRIPTIONS_GATEWAY:
      "https://test.supabase.co/functions/v1/trix-subscriptions",
    SUPABASE_SUBSCRIPTIONS_TOKEN: "private",
  };
  globalThis.fetch = async () => {
    calls++;
    return Response.json({
      events: [{ id: "brand-new" }],
      metadata: { total: 1 },
    });
  };
  try {
    assert.equal((await liveCatalogue(env)).events[0].id, "brand-new");
    await liveCatalogue(env);
    assert.equal(calls, 1);
    clearLiveCatalogue();
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(liveCatalogue(env));
  } finally {
    clearLiveCatalogue();
    globalThis.fetch = originalFetch;
  }
});
test("validation rejects bad dates and preserves stable links when names change", () => {
  assert.throws(() =>
    eventRow({ name: "Event", topics: ["AI"], start: "2027-02-30" }),
  );
  assert.throws(() => eventRow({ name: "Event", topics: [] }));
  const row = eventRow({ name: "Old", topics: ["AI"], start: "2027-01-01" });
  assert.equal(eventRow({ name: "New", topics: ["AI"] }, row).slug, row.slug);
});

test("initial migration accepts empty 201 and 204 REST responses without treating a successful write as a failure", async () => {
  const transport = async (target, options = {}) => {
    const u = new URL(target),
      method = options.method || "GET";
    if (method === "GET") return Response.json([]);
    return new Response(null, { status: method === "POST" ? 201 : 204 });
  };
  const r = await catalogueGateway(
    new Request("https://private.gateway/catalogue/seed", {
      method: "POST",
      body: JSON.stringify({
        phase: "begin",
        digest: "a".repeat(64),
        expected: 2,
        manifest: { snapshotAt: "2026-12-09" },
      }),
    }),
    "catalogue/seed",
    {
      projectUrl: "https://test.supabase.co",
      projectKey: "sb_secret_only_in_edge",
      transport,
    },
  );
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ready: true });
});
