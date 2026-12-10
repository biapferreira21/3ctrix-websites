import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  filterEvents,
  initialEventFilters,
  rankingMetrics,
  reach,
  audienceSignal,
  inWeek,
} from "../src/lib/events.ts";
import { clusterLocations } from "../src/lib/event-map.ts";
import { metricRequest } from "../src/lib/event-metrics.ts";
const events = JSON.parse(readFileSync("public/events/catalogue.json"));
test("public fields are English and operational verification notes are excluded", () => {
  const forbidden =
    /Por anunciar|Por confirmar|Competição|Escola de verão|Formação|Lista fornecida|Lista curada|edição 2026|aberto em browser|Historical attendance is shown/i;
  for (const e of events) {
    for (const key of [
      "name",
      "city",
      "country",
      "kind",
      "source",
      "linkStatus",
      "dateNote",
      "description",
    ])
      assert.ok(
        !forbidden.test(e[key]) && !/\bUsa\b/.test(e[key]),
        e.id + " " + key,
      );
    assert.equal(e.notes, "");
    assert.equal(e.originalNotes, undefined);
    assert.equal(e.originalDateNote, undefined);
    assert.ok(e.country);
  }
  assert.equal(new Set(events.map((e) => e.slug)).size, events.length);
  assert.ok(events.every((e) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)));
  assert.ok(
    !events.some(
      (e) =>
        [
          "Antwerpen",
          "New York City",
          "Las Vegas, NV",
          "Anaheim, CA",
          "Serbia and Montenegro",
        ].includes(e.city) || e.country === "Serbia and Montenegro",
    ),
  );
});
test("search uses word prefixes and Portuguese synonyms, without Asia/media substring matches", () => {
  const base = {
    ...events[0],
    name: "Asia Media Summit",
    fullName: "",
    topics: ["Tech"],
    city: "London",
    country: "United Kingdom",
    aliases: [],
    start: "2027-01-01",
    end: "2027-01-02",
  };
  assert.equal(
    filterEvents([base], { ...initialEventFilters, search: "IA" }).length,
    0,
  );
  const ai = { ...base, id: "ai", topics: ["AI"] };
  assert.equal(
    filterEvents([base, ai], { ...initialEventFilters, search: "IA" }).length,
    1,
  );
  assert.deepEqual(
    filterEvents(events, { ...initialEventFilters, search: "IA" }).map(
      (e) => e.id,
    ),
    filterEvents(events, { ...initialEventFilters, search: "AI" }).map(
      (e) => e.id,
    ),
  );
  for (const [a, b] of [
    ["Lisboa", "Lisbon"],
    ["Munique", "Munich"],
  ])
    assert.deepEqual(
      filterEvents(events, { ...initialEventFilters, search: a }).map(
        (e) => e.id,
      ),
      filterEvents(events, { ...initialEventFilters, search: b }).map(
        (e) => e.id,
      ),
    );
  assert.ok(
    filterEvents(events, { ...initialEventFilters, region: "Europe" }).every(
      (e) => e.region === "Europe",
    ),
  );
  assert.ok(
    filterEvents(events, {
      ...initialEventFilters,
      verification: "needs-review",
    }).every((e) => e.reviewStatus === "needs-review"),
  );
});
test("scores need two signals, exclude organisation metrics and count shared series only once", () => {
  const seen = new Set();
  for (const e of events) {
    const metrics = rankingMetrics(e);
    if (metrics.length < 2) assert.equal(reach(e).score, null);
    for (const m of metrics) {
      assert.notEqual(m.scope, "organizer");
      if (m.scope === "series") {
        const k = m.type + "|" + m.source;
        assert.ok(!seen.has(k), "Repeated series " + k);
        seen.add(k);
      }
    }
  }
  const mwc = events.find((e) => e.id === "xl-476");
  assert.notEqual(audienceSignal(mwc)?.scope, "organizer");
  assert.equal(audienceSignal(mwc)?.type, "attendance");
  const web = events.filter((e) =>
    e.metrics.some(
      (m) => m.scope === "series" && m.source.includes("/web-summit"),
    ),
  );
  assert.ok(web.length >= 4);
  assert.equal(
    web.filter((e) => rankingMetrics(e).some((m) => m.scope === "series"))
      .length,
    1,
  );
});
test("weekly agenda includes a spanning event once, including a month boundary", () => {
  const e = { ...events[0], start: "2027-01-29", end: "2027-02-04" };
  assert.equal(inWeek([e], "2027-02-01").length, 1);
  assert.equal(inWeek([e], "2027-02-08").length, 0);
});
test("map clustering merges nearby screen points and keeps approximate country pins separate", () => {
  const p = {
      name: "A",
      x: 100,
      y: 100,
      lat: 50,
      lon: 1,
      countryOnly: false,
      items: ["a"],
    },
    near = { ...p, name: "B", x: 110, items: ["b"] },
    country = { ...near, name: "country", countryOnly: true, items: ["c"] };
  assert.equal(clusterLocations([p, near, country]).length, 2);
  assert.equal(clusterLocations([p, { ...near, x: 160 }, country]).length, 3);
  assert.equal(
    clusterLocations([p, near, country]).flatMap((c) => c.items).length,
    3,
  );
});
test("anonymous metrics accept only known actions, respect DNT and redact identifiers in queries", async () => {
  const written = [],
    env = {
      EVENTS_STORE: {
        async put(key, value, options) {
          written.push({ key, value: JSON.parse(value), options });
        },
      },
    };
  const request = (data, headers = {}) =>
    new Request("https://3ctrix.com/api/events/metrics", {
      method: "POST",
      headers: { Origin: "https://3ctrix.com", ...headers },
      body: JSON.stringify(data),
    });
  assert.equal(
    (
      await metricRequest(
        request({ action: "website", eventId: "xl-476" }),
        env,
      )
    ).status,
    204,
  );
  assert.equal(
    (
      await metricRequest(
        request({ action: "search_empty", query: "test@example.com" }),
        env,
      )
    ).status,
    204,
  );
  assert.equal(written[1].value.query, "[redacted]");
  await metricRequest(
    request({ action: "website", eventId: "xl-476" }, { DNT: "1" }),
    env,
  );
  assert.equal(written.length, 2);
  assert.equal(
    (await metricRequest(request({ action: "unknown" }), env)).status,
    422,
  );
  assert.equal(
    (
      await metricRequest(
        request({ action: "website", eventId: "javascript:bad" }),
        env,
      )
    ).status,
    422,
  );
  assert.equal(
    (
      await metricRequest(
        request({ action: "website", eventId: "unverified-136" }),
        env,
      )
    ).status,
    204,
  );
  assert.equal(new Set(written.map((e) => e.key)).size, written.length);
  assert.ok(written.every((e) => e.options.expirationTtl === 30 * 86400));
  assert.equal(written[1].options.metadata.query, "[redacted]");
});
test("data preparation is repeatable and does not replace real modification dates with build time", () => {
  const before = readFileSync("public/events/catalogue.json", "utf8");
  execFileSync("node", ["scripts/prepare-events-public.mjs"]);
  assert.equal(readFileSync("public/events/catalogue.json", "utf8"), before);
});
