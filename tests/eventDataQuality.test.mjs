import test from "node:test";
import assert from "node:assert/strict";
import { auditEventData } from "../scripts/audit-event-data.mjs";
import {
  legacyCityCollectionPath,
  currentEventPrice,
} from "../src/lib/event-data-quality.ts";
const base = {
  id: "one",
  slug: "one",
  name: "Conference",
  city: "Seattle",
  country: "United States",
  countryCode: "US",
  website: "https://example.com",
  start: "2027-01-01",
  end: "2027-01-02",
  dateStatus: "confirmed",
  precision: "city",
  coordinates: [47.6, -122.3],
  timeZone: "America/Los_Angeles",
};
test("data audit distinguishes valid retained past editions from invalid data and accounts for every date bucket", () => {
  const events = [
    base,
    {
      ...base,
      id: "past",
      slug: "past",
      start: "2026-01-01",
      end: "2026-01-02",
    },
    { ...base, id: "tba", slug: "tba", start: "", end: "", dateStatus: "tba" },
  ];
  const report = auditEventData(
    { events, metadata: { total: 3 } },
    "2026-12-12",
  );
  assert.equal(report.errors.length, 0);
  assert.equal(report.coverage.retainedPastEditions, 1);
  assert.equal(report.coverage.upcomingOrUndated, 2);
  assert.equal(
    report.coverage.confirmed +
      report.coverage.provisional +
      report.coverage.unverified +
      report.coverage.tba,
    3,
  );
});
test("data audit finds impossible dates, corrupt coordinates, state abbreviations and duplicate identities", () => {
  const report = auditEventData(
    {
      events: [
        { ...base, start: "2027-02-30", city: "WA", coordinates: [200, 0] },
        base,
      ],
      metadata: { total: 3 },
    },
    "2026-12-12",
  );
  const codes = report.errors.map((e) => e.code);
  for (const c of [
    "invalid-dates",
    "invalid-city-coordinates",
    "duplicate-id",
    "duplicate-slug",
    "count-mismatch",
  ])
    assert.ok(codes.includes(c));
  assert.ok(report.warnings.some((e) => e.code === "state-as-city"));
});
test("old collection links map only to their canonical city, never guessed event identities", () => {
  assert.equal(legacyCityCollectionPath("geneve"), "/events/geneva");
  assert.equal(legacyCityCollectionPath("nurnberg"), "/events/nuremberg");
  assert.equal(legacyCityCollectionPath("ca"), undefined);
  assert.equal(legacyCityCollectionPath("web-summit-2027"), undefined);
});
test("international proper names do not collapse into false duplicate speaker warnings", () => {
  const report = auditEventData(
    [
      {
        ...base,
        details: { speakers: ["Марʼяна Шама", "Слава Павлюк", "Ігор Пукіш"] },
      },
    ],
    "2026-12-12",
  );
  assert.ok(!report.warnings.some((e) => e.code === "duplicate-speakers"));
});
test("zero-duration conference timestamps are flagged as placeholders rather than trusted hours", () => {
  const report = auditEventData(
    [
      {
        ...base,
        details: {
          startsAt: "2027-01-01T04:00:00Z",
          endsAt: "2027-01-01T04:00:00Z",
        },
      },
    ],
    "2026-12-13",
  );
  assert.ok(report.warnings.some((e) => e.code === "placeholder-times"));
});
test("expired offers stay in storage but cannot be used as current detail or comparison prices", () => {
  const e = {
    ...base,
    details: {
      priceFrom: { amount: 89, currency: "EUR", validUntil: "2026-12-12" },
    },
  };
  assert.equal(currentEventPrice(e, "2026-12-12").amount, 89);
  assert.equal(currentEventPrice(e, "2026-12-13"), undefined);
  assert.equal(e.details.priceFrom.amount, 89);
  assert.equal(
    currentEventPrice(
      { ...e, details: { priceFrom: { amount: 89, currency: "BAD!" } } },
      "2026-12-12",
    ),
    undefined,
  );
});
