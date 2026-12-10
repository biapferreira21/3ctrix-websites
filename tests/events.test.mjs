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
  dateCounts,
  dateBucket,
  ongoing,
  coherentFilters,
  initialEventFilters,
  pageFromQuery,
  eventCount,
  makeEventICS,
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
  const meta = JSON.parse(
    readFileSync(
      new URL("../src/content/events/catalogue-meta.json", import.meta.url),
    ),
  );
  assert.equal(events.length, meta.total);
  assert.equal(meta.sourceRecords, report.total);
  const provenance = events.flatMap((e) => e.provenance || [e]);
  assert.equal(provenance.length, report.total);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
  assert.equal(provenance.filter((e) => e.origin === "workbook").length, 2576);
  assert.equal(
    provenance.filter((e) => e.origin === "unverified-sheet").length,
    137,
  );
  assert.equal(report.previousMatched + report.previousAdded, 447);
  assert.ok(events.every((e) => !("followers" in e)));
  const stored = JSON.parse(
    readFileSync("src/content/events/social-audience.json"),
  );
  assert.equal(
    Object.values(stored).filter((e) => e.followers !== null).length,
    1389,
  );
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
    assert.ok(Number.isInteger(reach(e).score), name);
  }
});
test("index has a numeric baseline, discounts incomplete data and excludes organisation metrics", () => {
  const e = { ...events[0], reachIndex: undefined, metrics: [] };
  assert.deepEqual(reach(e), { score: 0, signals: 0 });
  e.metrics = [{ type: "linkedin", value: 1_000_000, scope: "organizer" }];
  assert.deepEqual(reach(e), { score: 0, signals: 0 });
  e.metrics.push({ type: "attendance", value: 200_000, scope: "event" });
  assert.deepEqual(reach(e), { score: 30, signals: 1 });
  e.metrics = [{ type: "linkedin", value: 0, scope: "event" }];
  assert.deepEqual(reach(e), { score: 0, signals: 1 });
  e.metrics = [{ type: "linkedin", value: 1_000_000, scope: "event" }];
  assert.deepEqual(reach(e), { score: 50, signals: 1 });

  const low = {
      ...e,
      id: "low",
      name: "low",
      metrics: [
        { type: "linkedin", value: 500, scope: "event" },
        { type: "attendance", value: 100, scope: "event" },
      ],
    },
    high = {
      ...e,
      id: "high",
      name: "high",
      metrics: [
        { type: "linkedin", value: 5000, scope: "series" },
        { type: "attendance", value: 1000, scope: "event" },
      ],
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

test("date coverage is exhaustive and disjoint, including undated unverified entries", () => {
  const upcoming = filterEvents(events, initialEventFilters, "2026-12-10"),
    counts = dateCounts(upcoming);
  assert.equal(
    Object.values(counts).reduce((a, b) => a + b),
    upcoming.length,
  );
  for (const state of ["tba", "provisional", "unverified"])
    assert.equal(
      filterEvents(
        events,
        { ...initialEventFilters, period: state },
        "2026-12-10",
      ).length,
      counts[state],
    );
  assert.equal(
    filterEvents(
      events,
      { ...initialEventFilters, confirmed: true },
      "2026-12-10",
    ).length,
    counts.confirmed,
  );
  assert.equal(
    coherentFilters({ ...initialEventFilters, confirmed: true, period: "tba" })
      .confirmed,
    false,
  );
  assert.ok(
    upcoming.every((e) => !e.start || (e.end || e.start) >= "2026-12-10"),
  );
  assert.equal(eventCount(1), "1 event");
  assert.equal(eventCount(2), "2 events");
});
test("upcoming date sort keeps ongoing conferences but excludes ended single-day events", () => {
  const e = { ...events[0], start: "2026-12-07", end: "2026-12-07" },
    running = { ...e, id: "running", end: "2026-12-11" };
  const result = filterEvents([e, running], initialEventFilters, "2026-12-10");
  assert.deepEqual(
    result.map((e) => e.id),
    ["running"],
  );
  assert.equal(ongoing(running, "2026-12-10"), true);
  assert.equal(
    sortEvents(
      [{ ...e, id: "future", start: "2026-12-11", end: "2026-12-11" }, running],
      "date",
      "2026-12-10",
    )[0].id,
    "running",
  );
});
test("canonical places, aliases and reviewed rebrands retain every source and working discovery", () => {
  assert.ok(
    events.every(
      (e) => e.countryCode !== "CS" && !/Serbia and Montenegro/.test(e.country),
    ),
  );
  assert.ok(!events.some((e) => /Converence/.test(e.name)));
  const signal = events.find((e) => e.id === "xl-1656");
  assert.ok(signal.aliasIds.includes("xl-1652"));
  assert.equal(signal.provenance.length, 2);
  assert.equal(signal.dateStatus, "provisional");
  assert.equal(
    filterEvents(events, {
      ...initialEventFilters,
      search: "Paris Blockchain Week",
    }).filter((e) => e.start === "2027-07-06").length,
    1,
  );
  assert.equal(
    filterEvents(
      events,
      { ...initialEventFilters, search: "Web Summit" },
      "2026-12-10",
    ).length,
    9,
  );
  assert.equal(
    filterEvents(
      events,
      { ...initialEventFilters, category: "AI", country: "PT" },
      "2026-12-10",
    ).length,
    14,
  );
  for (const city of ["Amsterdam", "Munich", "New York", "Cape Town"])
    assert.ok(
      events.some((e) => e.city === city),
      city,
    );
  assert.equal(pageFromQuery("2"), 1);
  for (const invalid of ["-2", "NaN", "0", null])
    assert.equal(pageFromQuery(invalid), 0);
});
test("reach counts each kind of signal once after duplicate records are merged", () => {
  const e = {
    ...events[0],
    reachIndex: undefined,
    metrics: [
      { type: "linkedin", value: 100, scope: "event", asOf: "2025" },
      { type: "linkedin", value: 200, scope: "series", asOf: "2026" },
    ],
  };
  assert.equal(reach(e).signals, 1);
  assert.ok(events.every((e) => reach(e).signals <= 4));
});
test("ICS works without Google sign-in, escapes Unicode and folds lines by UTF-8 bytes", () => {
  const e = {
    ...events[0],
    id: "test",
    name: "Conference, science; maths",
    description: "é".repeat(100) + "\nA new line",
    start: "2027-01-30",
    end: "2027-02-02",
    details: undefined,
  };
  const text = makeEventICS(e, "2026-12-10T12:00:00Z");
  assert.ok(text.includes("DTSTART;VALUE=DATE:20270130"));
  assert.ok(text.includes("DTEND;VALUE=DATE:20270203"));
  assert.ok(text.includes("SUMMARY:Conference\\, science\\; maths"));
  assert.ok(text.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(text.includes("UID:test@events.3ctrix.com"));
  assert.equal(makeEventICS({ ...e, start: "" }), undefined);
  const timed = {
    ...e,
    timeZone: "Europe/Lisbon",
    details: {
      startsAt: "2027-01-30T09:30+0000",
      endsAt: "2027-01-30T17:00:00+00:00",
    },
  };
  assert.ok(makeEventICS(timed).includes("DTSTART:20270130T093000Z"));
  const local = { ...timed, details: { startsAt: "2027-01-30T09:30" } };
  assert.ok(
    makeEventICS(local).includes("DTSTART;TZID=Europe/Lisbon:20270130T093000"),
  );
  assert.equal(
    new URL(calendarLink(timed)).searchParams.get("dates"),
    "20270130T093000Z/20270130T170000Z",
  );
});

test("all published event times produce valid calendar links and ICS files", () => {
  for (const event of events) {
    assert.doesNotThrow(() => calendarLink(event), event.id);
    assert.doesNotThrow(() => makeEventICS(event), event.id);
  }
});
