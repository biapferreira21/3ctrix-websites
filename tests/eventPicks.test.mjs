import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  importRow,
  publicEvent,
  eventRow,
  editorialFields,
  safeLogo,
} from "../supabase/functions/trix-subscriptions/catalogue-model.mjs";
import { catalogueGateway } from "../supabase/functions/trix-subscriptions/catalogue.mjs";
import { sortEvents, reach } from "../src/lib/events.ts";
import { ratingSubject } from "../src/lib/event-ratings.ts";
import { compareEventPicks, hasActiveEventCode } from "../src/lib/event-offers.ts";
const events = JSON.parse(fs.readFileSync("public/events/catalogue.json"));
const pick = {
  enabled: true,
  ambassador: true,
  note: "A short recommendation.",
  code: "Example20",
  benefit: "20% off selected passes",
  ticketURL: "https://example.com/tickets",
  postURL: "",
  expiresOn: "2027-06-15",
  order: 0,
};
test("editorial choices never change the index, positions or review identity", () => {
  const source = events.slice(0, 100),
    selected = source.map((e, i) =>
      publicEvent({
        ...importRow(e),
        data: { ...importRow(e).data, editorial: { ...pick, order: 100 - i } },
      }),
    );
  assert.deepEqual(
    sortEvents(selected, "reach", "2026-12-11").map((e) => e.id),
    sortEvents(source, "reach", "2026-12-11").map((e) => e.id),
  );
  source.forEach((e, i) => {
    assert.deepEqual(reach(selected[i]), reach(e));
    assert.equal(ratingSubject(selected[i]), ratingSubject(e));
  });
});
test("unpublished recommendations and codes remain private and survive subsequent edits", () => {
  const first = importRow(events[0]);
  first.data.editorial = { ...pick, enabled: false };
  assert.equal(publicEvent(first).editorial, undefined);
  const saved = eventRow(
    { ...publicEvent(first), editorial: { ...pick, enabled: false } },
    first,
  );
  assert.equal(saved.data.editorial.code, "Example20");
  assert.equal(publicEvent(saved).editorial, undefined);
  assert.equal(editorialFields(saved.data.editorial, true).code, "Example20");
  const active = eventRow(
    {
      ...publicEvent(saved),
      editorial: { ...saved.data.editorial, enabled: true },
    },
    saved,
  );
  assert.equal(publicEvent(active).editorial.code, "Example20");
});
test("unsafe links, invalid dates and remote logo trackers are excluded", () => {
  const p = editorialFields({
    ...pick,
    note: "n".repeat(500),
    ticketURL: "javascript:alert(1)",
    expiresOn: "2027-02-30",
  });
  assert.equal(p.note.length, 240);
  assert.equal(p.ticketURL, "");
  assert.equal(p.expiresOn, "");
  assert.equal(safeLogo("https://tracking.example/logo.png"), "");
  assert.equal(safeLogo("data:image/svg+xml,<svg>"), "");
  const logo =
    "https://jvvixaznbjjssghghicw.supabase.co/storage/v1/object/public/event-logos/x/1.webp";
  assert.equal(safeLogo(logo), logo);
});
test("commission and affiliate metadata are excluded from public offers", () => {
  const row = importRow(events[0]);
  row.data.editorial = {
    ...pick,
    affiliate: true,
    commission: "Private contract terms",
    contactEmail: "private@example.invalid",
  };
  const published = publicEvent(row);
  assert.equal(published.editorial.affiliate, undefined);
  assert.equal(published.editorial.commission, undefined);
  assert.equal(published.editorial.contactEmail, undefined);
  const saved = eventRow(published, row);
  assert.equal(saved.data.editorial.affiliate, undefined);
  assert.equal(editorialFields({ ...pick, affiliate: "true" }).affiliate, undefined);
  assert.equal(editorialFields(pick).affiliate, undefined);
});
test("code directory excludes past editions, expired codes and unpublished offers, with owner priority breaking same-date ties", () => {
  const current = { ...events[0], start: "2027-01-01", end: "2027-01-02", editorial: { ...pick, order: 2 } };
  const first = { ...current, id: "first", editorial: { ...pick, order: 0 } };
  const expired = { ...current, editorial: { ...pick, expiresOn: "2026-12-10" } };
  const past = { ...current, start: "2026-12-01", end: "" };
  const hidden = { ...current, editorial: { ...pick, enabled: false } };
  const blank = { ...current, editorial: { ...pick, code: "  " } };
  assert.equal(hasActiveEventCode(expired, "2026-12-11"), false);
  assert.equal(hasActiveEventCode(past, "2026-12-11"), false);
  assert.equal(hasActiveEventCode(hidden, "2026-12-11"), false);
  assert.equal(hasActiveEventCode(blank, "2026-12-11"), false);
  assert.deepEqual([current, first, expired, past, hidden, blank]
    .filter((e) => hasActiveEventCode(e, "2026-12-11"))
    .sort(compareEventPicks).map((e) => e.id), ["first", current.id]);
  assert.equal(hasActiveEventCode({ ...current, editorial: { ...pick, expiresOn: "2026-12-11" } }, "2026-12-11"), true);
});
function uploadFixture(role = "owner", privateBucket = false) {
  const calls = [],
    id = events[0].id;
  const transport = async (target, options = {}) => {
    const u = new URL(target),
      method = options.method || "GET";
    calls.push({ path: u.pathname, method, options });
    if (u.pathname === "/auth/v1/user")
      return Response.json({ id: role, email_confirmed_at: "2026-12-11" });
    if (u.pathname === "/rest/v1/trix_event_admins")
      return Response.json(role === "owner" ? [{ user_id: "owner" }] : []);
    if (u.pathname === "/rest/v1/trix_events") return Response.json([{ id }]);
    if (u.pathname === "/storage/v1/bucket/event-logos")
      return privateBucket
        ? Response.json({ public: false })
        : new Response(null, { status: 404 });
    if (u.pathname === "/storage/v1/bucket")
      return Response.json({ name: "event-logos" }, { status: 200 });
    if (u.pathname.startsWith("/storage/v1/object/event-logos/"))
      return Response.json({ Key: u.pathname });
    throw Error("Unexpected request");
  };
  const call = (image) =>
    catalogueGateway(
      new Request("https://private.gateway/catalogue/manage", {
        method: "POST",
        body: JSON.stringify({
          action: "uploadLogo",
          access_token: "access",
          eventId: id,
          image,
        }),
      }),
      "catalogue/manage",
      {
        projectUrl: "https://jvvixaznbjjssghghicw.supabase.co",
        projectKey: "sb_secret_only_in_edge",
        transport,
      },
    );
  return { call, calls };
}
const webp =
  "data:image/webp;base64," +
  Buffer.from("RIFF0000WEBPVP8 sample-only-for-transport-test").toString(
    "base64",
  );
test("logo upload is owner-only and restricted to a dedicated public WebP bucket", async () => {
  const f = uploadFixture();
  const r = await f.call(webp);
  assert.equal(r.status, 200);
  assert.ok(
    (await r.json()).logoURL.startsWith(
      "https://jvvixaznbjjssghghicw.supabase.co/storage/v1/object/public/event-logos/",
    ),
  );
  const bucket = JSON.parse(
    f.calls.find((c) => c.method === "POST" && c.path === "/storage/v1/bucket")
      .options.body,
  );
  assert.deepEqual(bucket.allowed_mime_types, ["image/webp"]);
  assert.equal(bucket.file_size_limit, 80000);
  assert.equal(bucket.public, true);
  const no = uploadFixture("reader");
  assert.equal((await no.call(webp)).status, 403);
  assert.ok(no.calls.every((c) => !c.path.startsWith("/storage/")));
});
test("invalid logo uploads are rejected and a pre-existing private bucket is never made public", async () => {
  const f = uploadFixture();
  assert.equal(
    (await f.call("data:image/svg+xml;base64,PHN2Zz4=")).status,
    422,
  );
  assert.ok(f.calls.every((c) => !c.path.startsWith("/storage/")));
  const privateBucket = uploadFixture("owner", true);
  assert.equal((await privateBucket.call(webp)).status, 422);
  assert.ok(privateBucket.calls.every((c) => c.method === "GET"));
});
