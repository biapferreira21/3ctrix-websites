import test from "node:test";
import assert from "node:assert/strict";
import { comparisonPrice, surpriseEvent } from "../src/lib/event-explore.ts";
import { globeEase, interpolateGlobePosition } from "../src/lib/event-map.ts";

test("surprise selection stays inside the supplied filters and avoids immediate repetition", () => {
  const filtered = [{ id: "lisbon" }, { id: "berlin" }];
  assert.equal(
    surpriseEvent([], [], () => 0),
    undefined,
  );
  assert.equal(surpriseEvent(filtered, ["lisbon"], () => 0).id, "berlin");
  assert.equal(
    surpriseEvent(filtered, ["lisbon", "berlin"], () => 0).id,
    "lisbon",
  );
  assert.equal(surpriseEvent([filtered[0]], ["lisbon"], () => 0).id, "lisbon");
});

test("comparison prices never present expired or malformed recorded prices as current", () => {
  const event = {
    details: {
      priceFrom: { amount: 99, currency: "EUR", validUntil: "2027-01-01" },
    },
  };
  assert.equal(comparisonPrice(event, "2026-12-12"), "From €99.00");
  assert.equal(comparisonPrice(event, "2027-01-02"), "Price TBA");
  assert.equal(
    comparisonPrice(
      { details: { priceFrom: { amount: -1, currency: "EUR" } } },
      "2026-12-12",
    ),
    "Price TBA",
  );
  assert.equal(
    comparisonPrice(
      { details: { priceFrom: { amount: 10, currency: "invalid" } } },
      "2026-12-12",
    ),
    "Price TBA",
  );
});

test("globe travel crosses the date line without a full-world detour and clamps endpoints", () => {
  const from = { lat: 10, lon: 179 },
    to = { lat: 20, lon: -179 };
  assert.deepEqual(interpolateGlobePosition(from, to, -1), from);
  assert.deepEqual(interpolateGlobePosition(from, to, 2), to);
  assert.ok(Math.abs(interpolateGlobePosition(from, to, 0.5).lon) > 178);
  assert.ok(
    Math.abs(
      interpolateGlobePosition({ lat: 0, lon: 1080 }, { lat: 0, lon: 1 }, 0.5)
        .lon,
    ) <= 1,
  );
  assert.equal(globeEase(0), 0);
  assert.equal(globeEase(1), 1);
});
