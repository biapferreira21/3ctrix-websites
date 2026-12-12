import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  eventFeed,
  discoverySelection,
  discoveryPageURL,
  indexableDirectoryQuery,
  publicEventRecord,
} from "../src/lib/event-discovery.ts";
import { eventSchema } from "../src/lib/event-pages.ts";
const original = JSON.parse(fs.readFileSync("public/events/catalogue.json"));
const base = {
  ...original[0],
  start: "2027-03-01",
  end: "2027-03-03",
  dateStatus: "confirmed",
  city: "Lisbon",
  country: "Portugal",
  countryCode: "PT",
  topics: ["AI"],
  format: "In person",
  updatedAt: "2026-12-11",
};
const dated = { ...base, id: "a", slug: "a", name: "AI One" },
  later = {
    ...base,
    id: "b",
    slug: "b",
    name: "AI Two",
    start: "2027-04-01",
    end: "2027-04-02",
  },
  unknown = {
    ...base,
    id: "c",
    slug: "c",
    name: "AI Unknown",
    start: "",
    end: "",
    dateStatus: "tba",
  };
test("agent feed filters overlapping dates, preserves uncertainty, and places undated events last", () => {
  const all = eventFeed(
    [unknown, later, dated],
    new URLSearchParams(),
    "2026-12-11",
    "2026-12-11",
  );
  assert.deepEqual(
    all.events.map((e) => e.id),
    ["a", "b", "c"],
  );
  assert.equal(all.events[2].startDate, null);
  const range = eventFeed(
    [unknown, later, dated],
    new URLSearchParams("from=2027-03-02&to=2027-03-05&country=pt&category=AI"),
    "2026-12-11",
    "2026-12-11",
  );
  assert.deepEqual(
    range.events.map((e) => e.id),
    ["a"],
  );
  assert.equal(
    eventFeed(
      [unknown, dated],
      new URLSearchParams("dates=confirmed"),
      "2026-12-11",
      "2026-12-11",
    ).total,
    1,
  );
  assert.equal(
    eventFeed(
      [unknown, dated],
      new URLSearchParams("dates=tba"),
      "2026-12-11",
      "2026-12-11",
    ).events[0].dateStatus,
    "tba",
  );
});
test("paginated feeds are bounded and next links preserve the search", () => {
  const rows = Array.from({ length: 105 }, (_, i) => ({
    ...base,
    id: String(i),
    slug: "event-" + i,
    name: "AI " + String(i).padStart(3, "0"),
  }));
  const first = eventFeed(
    rows,
    new URLSearchParams("category=AI&limit=100"),
    "2026-12-11",
    "2026-12-11",
  );
  assert.equal(first.events.length, 100);
  const next = new URL(first.next);
  assert.equal(next.searchParams.get("category"), "AI");
  const second = eventFeed(rows, next.searchParams, "2026-12-11", "2026-12-11");
  assert.equal(second.events.length, 5);
  assert.equal(second.next, null);
  assert.equal(
    new Set([...first.events, ...second.events].map((e) => e.id)).size,
    105,
  );
});
test("invalid dates, unsupported filters and abusive page sizes are rejected", () => {
  for (const q of [
    "limit=1000",
    "limit=0",
    "page=-1",
    "page=10001",
    "from=2027-02-30",
    "from=2027-04-02&to=2027-04-01",
    "country=Portugal",
    "category=Unknown",
    "format=invalid",
    "dates=invalid",
    "q=" + "x".repeat(201),
  ])
    assert.throws(() =>
      eventFeed([dated], new URLSearchParams(q), "2026-12-11"),
    );
});
test("public projection excludes personal, social, commission and unknown fields", () => {
  const record = publicEventRecord(
    {
      ...base,
      email: "secret@example.invalid",
      followers: 999,
      privateNotes: "private",
      editorial: {
        enabled: true,
        code: "SAVE",
        benefit: "10% off",
        ticketURL: "https://example.com/tickets",
        expiresOn: "2026-12-10",
        commission: "private",
        contactEmail: "secret@example.invalid",
      },
    },
    "2026-12-11",
  );
  for (const k of [
    "email",
    "followers",
    "privateNotes",
    "editorial",
    "commission",
    "contactEmail",
    "offer",
  ])
    assert.equal(record[k], undefined);
});
test("HTML directory page two has distinct entries and retains real pagination URLs", () => {
  const a = discoverySelection(original, new URLSearchParams(), "2026-12-11"),
    b = discoverySelection(
      original,
      new URLSearchParams("page=2"),
      "2026-12-11",
    );
  assert.equal(a.items.length, 30);
  assert.equal(b.items.length, 30);
  assert.ok(b.items.every((e) => !a.items.some((x) => x.id === e.id)));
  assert.equal(discoveryPageURL("/events", 0), "/events");
  assert.equal(discoveryPageURL("/events", 1), "/events?page=2");
  assert.equal(indexableDirectoryQuery(new URLSearchParams("q=AI")), false);
  assert.equal(indexableDirectoryQuery(new URLSearchParams("page=2")), true);
});
test("event schema uses recorded prices and never promotes unknown dates or expired prices", () => {
  const priced = {
    ...base,
    details: {
      venueName: "Recorded venue",
      venueAddress: "1 Real Street",
      ticketURL: "https://example.com/tickets",
      priceFrom: {
        amount: 50,
        currency: "EUR",
        label: "Regular",
        tax: "included",
        asOf: "2026-12-11",
        validUntil: "2099-12-31",
      },
    },
  };
  const schema = eventSchema(priced);
  assert.equal(schema["@type"], "Event");
  assert.equal(schema.offers.price, 50);
  assert.equal(schema.offers.priceCurrency, "EUR");
  assert.equal(schema.location.name, "Recorded venue");
  assert.equal(schema.organizer, undefined);
  assert.equal(schema.location.geo, undefined);
  assert.equal(
    eventSchema({ ...priced, start: "", end: "", dateStatus: "tba" })["@type"],
    "WebPage",
  );
  assert.equal(
    eventSchema({ ...priced, dateStatus: "unverified" })["@type"],
    "WebPage",
  );
  assert.equal(
    eventSchema({
      ...priced,
      details: {
        ...priced.details,
        priceFrom: { ...priced.details.priceFrom, validUntil: "2020-01-01" },
      },
    }).offers,
    undefined,
  );
});
