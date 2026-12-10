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
function fixture() {
  const rows = new Map(),
    kv = new Map();
  const original = globalThis.fetch;
  const env = {
    SUPABASE_SUBSCRIPTIONS_GATEWAY:
      "https://test.supabase.co/functions/v1/trix-subscriptions",
    SUPABASE_SUBSCRIPTIONS_TOKEN: "server-only",
    EVENT_RATINGS_SECRET: "private-rating-secret-with-at-least-32-characters",
    ASSETS: {
      async fetch() {
        return Response.json([event]);
      },
    },
    EVENTS_STORE: {
      async get(k) {
        return kv.get(k) || null;
      },
      async put(k, v) {
        kv.set(k, v);
      },
    },
  };
  const publicSummary = () =>
    rows.size
      ? [
          {
            subject_key: ratingSubject(event),
            review_count: rows.size,
            effective_count: rows.size,
            mean: 8,
            dimensions: { venue: { mean: 8, count: rows.size } },
            first_year: 2026,
            last_year: 2026,
          },
        ]
      : [];
  globalThis.fetch = async (target, options) => {
    const u = new URL(target),
      resource = u.pathname.split("/").pop();
    assert.equal(options.headers["x-trix-subscription-key"], "server-only");
    assert.ok(!u.href.includes("private-rating-secret"));
    if (resource === "trix_event_rating_summary")
      return Response.json(publicSummary());
    if (resource === "trix_save_event_rating") {
      const b = JSON.parse(options.body);
      rows.set(b.p_rater, {
        ...b.p_scores,
        attended_year: b.p_year,
        subject_key: b.p_subject,
        rater_hash: b.p_rater,
      });
      return Response.json(null);
    }
    if (resource === "trix_event_ratings") {
      const id = u.searchParams.get("rater_hash").slice(3),
        row = rows.get(id);
      if (options.method === "DELETE") {
        rows.delete(id);
        return Response.json([]);
      }
      return Response.json(row ? [row] : []);
    }
    throw Error("Unexpected test request");
  };
  const request = (
    method = "GET",
    data,
    cookie = "",
    origin = "https://3ctrix.com",
  ) =>
    new Request(
      "https://3ctrix.com/api/events/ratings" +
        (method === "GET" && data?.event ? "?event=" + data.event : ""),
      {
        method,
        headers: {
          ...(method === "GET"
            ? {}
            : { Origin: origin, "Content-Type": "application/json" }),
          ...(cookie ? { Cookie: cookie } : {}),
          "CF-Connecting-IP": "203.0.113.1",
        },
        ...(method === "GET" ? {} : { body: JSON.stringify(data) }),
      },
    );
  const body = {
    eventId: event.id,
    year: 2026,
    attended: true,
    scores: { venue: 8, speakers: 9, networking: 7 },
  };
  return {
    env,
    rows,
    kv,
    request,
    body,
    restore() {
      globalThis.fetch = original;
    },
  };
}
test("ratings require genuine-shaped scores, an attended edition, same-origin and known catalogue IDs", async () => {
  const f = fixture();
  try {
    for (const [data, status] of [
      [{ ...f.body, attended: false }, 422],
      [{ ...f.body, year: 2027 }, 422],
      [{ ...f.body, eventId: "unknown" }, 404],
      [{ ...f.body, scores: { venue: 10 } }, 422],
      [{ ...f.body, scores: { venue: 11, speakers: 8, networking: 9 } }, 422],
      [
        {
          ...f.body,
          scores: { venue: 8, speakers: 9, networking: 7, admin: 10 },
        },
        422,
      ],
    ])
      assert.equal(
        (await ratingRequest(f.request("POST", data), f.env)).status,
        status,
      );
    assert.equal(
      (
        await ratingRequest(
          f.request("POST", f.body, "", "https://evil.example"),
          f.env,
        )
      ).status,
      403,
    );
    assert.equal(f.rows.size, 0);
  } finally {
    f.restore();
  }
});
test("signed browser ownership updates one review, isolates other browsers, permits removal and never exposes identifiers publicly", async () => {
  const f = fixture();
  try {
    const r = await ratingRequest(f.request("POST", f.body), f.env);
    assert.equal(r.status, 200);
    const cookie = r.headers.get("Set-Cookie").split(";")[0];
    assert.match(r.headers.get("Set-Cookie"), /HttpOnly; SameSite=Lax/);
    assert.match(r.headers.get("Set-Cookie"), /; Secure/);
    assert.equal(f.rows.size, 1);
    assert.equal(
      (
        await (
          await ratingRequest(
            f.request("GET", { event: event.id }, cookie),
            f.env,
          )
        ).json()
      ).mine.year,
      2026,
    );
    await ratingRequest(
      f.request(
        "POST",
        { ...f.body, scores: { venue: 0, speakers: 0, networking: 0 } },
        cookie,
      ),
      f.env,
    );
    assert.equal(f.rows.size, 1, "updates do not add another vote");
    const other = await (
      await ratingRequest(f.request("GET", { event: event.id }), f.env)
    ).json();
    assert.equal(other.mine, null);
    const publicResponse = await ratingRequest(f.request(), f.env),
      publicData = JSON.stringify(await publicResponse.json());
    assert.ok(
      !/rater_hash|attended_year|203\.0\.113|server-only/.test(publicData),
    );
    assert.match(publicResponse.headers.get("Cache-Control"), /public/);
    const invalidCookie =
      cookie.slice(0, -1) + (cookie.endsWith("a") ? "b" : "a");
    assert.equal(
      (
        await (
          await ratingRequest(
            f.request("GET", { event: event.id }, invalidCookie),
            f.env,
          )
        ).json()
      ).mine,
      null,
    );
    await ratingRequest(
      f.request("DELETE", { eventId: event.id }, invalidCookie),
      f.env,
    );
    assert.equal(f.rows.size, 1, "forged cookie cannot delete review");
    await ratingRequest(
      f.request("DELETE", { eventId: event.id }, cookie),
      f.env,
    );
    assert.equal(f.rows.size, 0);
    assert.ok(
      [...f.kv.keys()].every(
        (k) => k.startsWith("rating-rate:") && !k.includes("203.0.113.1"),
      ),
    );
  } finally {
    f.restore();
  }
});
test("request limits and missing server configuration fail without accepting a rating", async () => {
  const f = fixture();
  try {
    let cookie = "";
    for (let n = 0; n < 40; n++) {
      const r = await ratingRequest(f.request("POST", f.body, cookie), f.env);
      assert.equal(r.status, 200);
      cookie = r.headers.get("Set-Cookie").split(";")[0];
    }
    assert.equal(f.rows.size, 1);
    assert.equal(
      (await ratingRequest(f.request("POST", f.body, cookie), f.env)).status,
      429,
    );
    assert.equal(
      (
        await ratingRequest(f.request("POST", f.body), {
          ...f.env,
          EVENT_RATINGS_SECRET: undefined,
        })
      ).status,
      503,
    );
  } finally {
    f.restore();
  }
});
