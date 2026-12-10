import test from "node:test";
import assert from "node:assert/strict";
import {
  communityIndex,
  ratingQuestions,
  ratingSubject,
  withEventRatings,
} from "../src/lib/event-ratings.ts";
import { ratingRequest } from "../src/lib/event-ratings.server.ts";
import { reach, sortEvents } from "../src/lib/events.ts";
const event = {
  id: "xl-1",
  name: "Sample 2027",
  city: "Lisbon",
  countryCode: "PT",
  start: "2027-10-01",
  end: "2027-10-02",
  reachIndex: { score: 40, signals: 2, version: 2 },
};
const summary = (mean, n = 1) => ({
  count: n,
  effectiveCount: n,
  mean,
  dimensions: {},
  years: [2026, 2026],
});
test("index keeps every original score without reviews, bounds first-vote influence and rewards reliable community experience", () => {
  for (const base of [0, 20, 50, 100])
    assert.equal(communityIndex(base).score, base);
  assert.ok(communityIndex(40, summary(10)).score < 44);
  assert.ok(communityIndex(40, summary(0)).score > 37);
  assert.ok(
    communityIndex(40, summary(9, 100)).score >
      communityIndex(40, summary(9)).score,
  );
  assert.ok(communityIndex(80, summary(2, 100)).score < 80);
  assert.equal(communityIndex(0, summary(0, 100)).score >= 0, true);
  assert.ok(communityIndex(100, summary(10, 10000)).score <= 100);
  assert.ok(communityIndex(0, summary(10, 100)).influence < 0.6);
  assert.equal(
    communityIndex(40, { ...summary(9), effectiveCount: NaN }).score,
    40,
  );
  assert.equal(
    ratingQuestions.reduce((n, q) => n + q.weight, 0),
    100,
  );
});
test("same local annual series shares feedback; different cities do not, and undated events remain after dated events", () => {
  const next = { ...event, name: "Sample 2028" };
  assert.equal(ratingSubject(event), ratingSubject(next));
  assert.notEqual(
    ratingSubject(event),
    ratingSubject({ ...event, city: "Porto" }),
  );
  const rated = withEventRatings([event], {
    [ratingSubject(event)]: summary(9, 100),
  })[0];
  assert.equal(reach(rated).score, communityIndex(40, rated.rating).score);
  assert.equal(
    sortEvents(
      [{ ...rated, id: "undated", start: "" }, event],
      "reach",
      "2026-12-10",
    )[0].id,
    event.id,
  );
});
