import test from "node:test";
import assert from "node:assert/strict";
import { readEventRatings } from "../src/lib/event-ratings.client.ts";

const empty = { summary: null, mine: null };
test("a temporary server failure recovers automatically, without inventing a rating", async () => {
  let calls = 0;
  const data = await readEventRatings("xl-1201", {
    signal: new AbortController().signal,
    async transport(url, options) {
      assert.equal(url, "/api/events/ratings?event=xl-1201");
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.method, undefined);
      return ++calls === 1
        ? Response.json({ error: "Unavailable" }, { status: 503 })
        : Response.json(empty);
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(data, empty);
});

test("a temporary connection failure recovers the recorded aggregate and own scores", async () => {
  let calls = 0;
  const recorded = {
    summary: { count: 2, mean: 9.3, effectiveCount: 1.7, dimensions: {} },
    mine: { scores: { venue: 9, speakers: 10, networking: 8 } },
  };
  assert.deepEqual(
    await readEventRatings("xl-1201", {
      signal: new AbortController().signal,
      async transport() {
        if (++calls === 1) throw new TypeError("Failed to fetch");
        return Response.json(recorded);
      },
    }),
    recorded,
  );
  assert.equal(calls, 2);
});

test("a persistent outage stops after three reads and does not report an empty result", async () => {
  let calls = 0;
  await assert.rejects(() =>
    readEventRatings("xl-1201", {
      signal: new AbortController().signal,
      async transport() {
        calls++;
        return Response.json({ error: "Unavailable" }, { status: 503 });
      },
    }),
  );
  assert.equal(calls, 3);
});

test("permission, missing-event and rate-limit errors are not automatically repeated", async () => {
  for (const status of [401, 403, 404, 429]) {
    let calls = 0;
    await assert.rejects(() =>
      readEventRatings("xl-1201", {
        signal: new AbortController().signal,
        async transport() {
          calls++;
          return Response.json({ error: "Unavailable" }, { status });
        },
      }),
    );
    assert.equal(calls, 1);
  }
});

test("leaving the page cancels queued retries", async () => {
  const controller = new AbortController();
  let calls = 0;
  const result = readEventRatings("xl-1201", {
    signal: controller.signal,
    async transport() {
      calls++;
      setTimeout(() => controller.abort(), 10);
      return Response.json({ error: "Unavailable" }, { status: 503 });
    },
  });
  await assert.rejects(result, { name: "AbortError" });
  assert.equal(calls, 1);
});

test("an unresponsive read times out, retries within bounds and remains an error", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      readEventRatings("xl-1201", {
        signal: new AbortController().signal,
        timeoutMs: 5,
        transport(_url, { signal }) {
          calls++;
          return new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          });
        },
      }),
    { name: "TimeoutError" },
  );
  assert.equal(calls, 3);
});
