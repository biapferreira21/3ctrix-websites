import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calendarLink,
  filterEvents,
  monthDays,
  onDay,
  reach,
  safeURL,
  sortEvents,
} from "../src/lib/events.ts";
const events = JSON.parse(
  readFileSync(new URL("../public/events/catalogue.json", import.meta.url)),
);
const report = JSON.parse(
  readFileSync(
    new URL("../src/content/events/import-report.json", import.meta.url),
  ),
);
const filters = {
  search: "",
  category: "",
  country: "",
  period: "",
  confirmed: false,
  format: "",
};
test("all workbook entries and all previous catalogue entries are accounted for without publishing private CRM data", () => {
  assert.equal(events.length, report.total);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
  assert.equal(events.filter((e) => e.origin === "workbook").length, 2576);
  assert.equal(
    events.filter((e) => e.origin === "unverified-sheet").length,
    137,
  );
  assert.equal(report.previousMatched + report.previousAdded, 447);
  assert.equal(events.filter((e) => e.followers !== null).length, 1390);
  for (const e of events) {
    assert.ok(e.name);
    assert.ok(e.description);
    assert.ok(!e.start || e.end >= e.start);
    assert.ok(!e.website || safeURL(e.website));
    if (e.coordinates) {
      assert.equal(e.coordinates.length, 2);
      assert.ok(Math.abs(e.coordinates[0]) <= 90);
      assert.ok(Math.abs(e.coordinates[1]) <= 180);
    }
    assert.ok(
      !JSON.stringify(e).match(
        /mail\.google\.com|@3ctrix\.com|proposta enviada|kari\.curto@/i,
      ),
    );
  }
  assert.ok(events.filter((e) => e.coordinates).length > 2400);
  for (const name of [
    "OpenAI DevDay",
    "AWS re:Invent",
    "Adobe Summit",
    "GitHub Universe",
    "Google I/O",
  ]) {
    const e = events.find((e) => e.name === name);
    assert.equal(e.audienceScope, "organizer", name);
    assert.equal(reach(e).score, null, name);
  }
});
test("reach preserves missingness, excludes parent organisations and uses only disclosed measured signals", () => {
  const e = { ...events[0], metrics: [] };
  assert.deepEqual(reach(e), { score: null, signals: 0 });
  e.metrics = [{ type: "linkedin", value: 1_000_000, scope: "organizer" }];
  assert.deepEqual(reach(e), { score: null, signals: 0 });
  e.metrics.push({ type: "attendance", value: 200_000, scope: "event" });
  assert.deepEqual(reach(e), { score: 100, signals: 1 });
  e.metrics = [{ type: "linkedin", value: 0, scope: "event" }];
  assert.deepEqual(reach(e), { score: 0, signals: 1 });
  const low = {
      ...e,
      id: "low",
      name: "low",
      metrics: [{ type: "linkedin", value: 500, scope: "event" }],
    },
    high = {
      ...e,
      id: "high",
      name: "high",
      metrics: [{ type: "linkedin", value: 5000, scope: "series" }],
    },
    unknown = { ...e, id: "unknown", name: "unknown", metrics: [] };
  assert.deepEqual(
    sortEvents([unknown, low, high], "reach").map((e) => e.id),
    ["high", "low", "unknown"],
  );
});
test("filters search accents and all topical categories and keep incomplete dates visible", () => {
  const e = {
    ...events[0],
    name: "Conferência São Paulo",
    topics: ["AI", "Fintech"],
    countryCode: "BR",
    start: "2027-01-30",
    end: "2027-02-02",
    dateStatus: "confirmed",
  };
  assert.equal(
    filterEvents([e], {
      ...filters,
      search: "sao paulo",
      category: "Fintech",
      period: "2027-02",
      confirmed: true,
    }).length,
    1,
  );
  assert.equal(
    filterEvents([e], { ...filters, period: "upcoming" }, "2027-02-01").length,
    1,
  );
  assert.equal(
    filterEvents([e], { ...filters, period: "upcoming" }, "2027-02-03").length,
    0,
  );
  const undated = { ...e, start: "", end: "", dateStatus: "tba" };
  assert.equal(
    filterEvents([undated], { ...filters, period: "upcoming" }).length,
    1,
  );
  assert.equal(
    filterEvents([undated], { ...filters, confirmed: true }).length,
    0,
  );
});
test("calendar includes multi-day and cross-month events, leap days and exclusive Google Calendar end dates", () => {
  const e = { ...events[0], start: "2027-01-30", end: "2027-02-02" };
  assert.equal(onDay([e], "2027-02-01").length, 1);
  assert.equal(onDay([e], "2027-02-03").length, 0);
  const days = monthDays("2028-02");
  assert.equal(days.length, 42);
  assert.ok(days.includes("2028-02-29"));
  assert.equal(new Date(days[0] + "T12:00Z").getUTCDay(), 1);
  assert.equal(
    new URL(calendarLink(e)).searchParams.get("dates"),
    "20270130/20270203",
  );
  assert.equal(calendarLink({ ...e, start: "" }), undefined);
  assert.equal(safeURL("javascript:alert(1)"), undefined);
  assert.equal(safeURL("https://user:pass@example.com"), undefined);
});
