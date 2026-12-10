import test from "node:test";
import assert from "node:assert/strict";
import { alertRequest, notifyConfirmedDates } from "../src/lib/event-alerts.ts";

function fixture() {
  const records = new Map(),
    emails = [];
  let catalogue = [
    {
      id: "undated",
      name: "Example conference",
      start: "",
      end: "",
      dateStatus: "tba",
      website: "https://example.com",
    },
  ];
  const env = {
    RESEND_API_KEY: "test-key",
    EVENTS_STORE: {
      async get(k) {
        return records.get(k) || null;
      },
      async put(k, v) {
        records.set(k, v);
      },
      async delete(k) {
        records.delete(k);
      },
      async list({ prefix }) {
        return {
          keys: [...records.keys()]
            .filter((k) => k.startsWith(prefix))
            .map((name) => ({ name })),
          list_complete: true,
        };
      },
    },
    ASSETS: {
      async fetch() {
        return Response.json(catalogue);
      },
    },
  };
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    emails.push(JSON.parse(options.body));
    return Response.json({ id: "test-delivery" });
  };
  const request = (body, origin = "https://3ctrix.com") =>
    new Request("https://3ctrix.com/api/events/alerts", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const payload = {
    eventId: "undated",
    email: "visitor@example.com",
    consent: true,
  };
  return {
    env,
    records,
    emails,
    request,
    payload,
    setCatalogue(v) {
      catalogue = v;
    },
    restore() {
      globalThis.fetch = original;
    },
  };
}
test("date alerts require validation, consent, same-origin and configured delivery", async () => {
  const f = fixture();
  try {
    assert.equal((await alertRequest(f.request(f.payload), {})).status, 503);
    assert.equal(
      (
        await alertRequest(
          f.request(f.payload, "https://elsewhere.test"),
          f.env,
        )
      ).status,
      403,
    );
    assert.equal(
      (await alertRequest(f.request({ ...f.payload, consent: false }), f.env))
        .status,
      422,
    );
    assert.equal(
      (
        await alertRequest(
          f.request({ ...f.payload, eventId: "unknown" }),
          f.env,
        )
      ).status,
      404,
    );
    assert.equal(f.emails.length, 0);
  } finally {
    f.restore();
  }
});
test("double opt-in resists link scanners; dates send once after confirmation; unsubscribe erases personal data", async () => {
  const f = fixture();
  try {
    assert.equal((await alertRequest(f.request(f.payload), f.env)).status, 200);
    assert.equal(f.emails.length, 1);
    const confirmation = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
    )[0];
    const unsubscribe = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=unsubscribe&token=[a-z0-9-]+/,
    )[0];
    const get = await alertRequest(new Request(confirmation), f.env);
    assert.equal(get.status, 200);
    assert.match(await get.text(), /form method="post"/);
    f.setCatalogue([
      {
        id: "undated",
        name: "Example conference",
        start: "2027-04-14",
        end: "2027-04-15",
        dateStatus: "confirmed",
        website: "https://example.com",
      },
    ]);
    await notifyConfirmedDates(f.env);
    assert.equal(f.emails.length, 1, "GET scanners cannot activate an alert");
    const token = new URL(confirmation).searchParams.get("token");
    const confirmed = await alertRequest(
      new Request(confirmation, {
        method: "POST",
        headers: { Origin: "https://3ctrix.com" },
        body: new URLSearchParams({ token }),
      }),
      f.env,
    );
    assert.equal(confirmed.status, 200);
    await notifyConfirmedDates(f.env);
    assert.equal(f.emails.length, 2);
    assert.match(f.emails[1].subject, /Dates confirmed/);
    await notifyConfirmedDates(f.env);
    assert.equal(f.emails.length, 2, "no repeated notifications");
    await alertRequest(new Request(unsubscribe), f.env);
    assert.ok(
      [...f.records.values()].some((v) => v.includes("visitor@example.com")),
    );
    await alertRequest(
      new Request(unsubscribe, {
        method: "POST",
        body: new URLSearchParams({
          token: new URL(unsubscribe).searchParams.get("token"),
        }),
      }),
      f.env,
    );
    assert.ok(
      ![...f.records.values()].some((v) => v.includes("visitor@example.com")),
    );
  } finally {
    f.restore();
  }
});
test("delivery failures roll back pending subscriptions and allow a fresh attempt", async () => {
  const f = fixture();
  try {
    globalThis.fetch = async () =>
      Response.json({ error: "test" }, { status: 503 });
    assert.equal((await alertRequest(f.request(f.payload), f.env)).status, 502);
    assert.ok(
      ![...f.records.values()].some((v) => v.includes("visitor@example.com")),
    );
  } finally {
    f.restore();
  }
});
test("expired index does not prevent requesting a new date alert", async () => {
  const f = fixture();
  try {
    await alertRequest(f.request(f.payload), f.env);
    const recordKey = [...f.records.keys()].find((k) => k.startsWith("alert:"));
    f.records.delete(recordKey);
    await alertRequest(f.request(f.payload), f.env);
    assert.equal(f.emails.length, 2);
  } finally {
    f.restore();
  }
});

test("newsletter requires email confirmation and is excluded from automatic date notifications", async () => {
  const f = fixture();
  try {
    const response = await alertRequest(
      f.request({ ...f.payload, eventId: "__newsletter" }),
      f.env,
    );
    assert.equal(response.status, 200);
    assert.equal(f.emails.length, 1);
    assert.match(f.emails[0].subject, /newsletter/);
    const url = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
    )[0];
    const html = await (await alertRequest(new Request(url), f.env)).text();
    assert.match(html, /Confirm your newsletter subscription/);
    await alertRequest(
      new Request(url, {
        method: "POST",
        body: new URLSearchParams({
          token: new URL(url).searchParams.get("token"),
        }),
      }),
      f.env,
    );
    await notifyConfirmedDates(f.env);
    assert.equal(
      f.emails.length,
      1,
      "no newsletter campaign is sent by the date-alert cron",
    );
  } finally {
    f.restore();
  }
});

test("native newsletter forms and confirmation POSTs work without query parameters or JavaScript", async () => {
  const f = fixture();
  try {
    const response = await alertRequest(
      new Request("https://3ctrix.com/api/events/newsletter", {
        method: "POST",
        headers: { Origin: "https://3ctrix.com", Accept: "text/html" },
        body: new URLSearchParams({
          email: "visitor@example.com",
          consent: "on",
        }),
      }),
      f.env,
      true,
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("Content-Type"), /text\/html/);
    assert.match(await response.text(), /Check your inbox/);
    const url = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/alerts\?action=confirm&token=[a-z0-9-]+/,
    )[0];
    const token = new URL(url).searchParams.get("token");
    const page = await (await alertRequest(new Request(url), f.env)).text();
    assert.match(page, /action="\/api\/events\/alerts\?action=confirm"/);
    assert.match(page, /name="action" value="confirm"/);
    assert.ok(
      [...f.records.values()].some((x) => x.includes('"status":"pending"')),
    );
    const post = () =>
      new Request("https://3ctrix.com/api/events/alerts", {
        method: "POST",
        headers: { Origin: "https://3ctrix.com", Accept: "text/html" },
        body: new URLSearchParams({ action: "confirm", token }),
      });
    assert.match(
      await (await alertRequest(post(), f.env)).text(),
      /newsletter subscription is active/,
    );
    assert.match(
      await (await alertRequest(post(), f.env)).text(),
      /already confirmed/,
    );
    assert.match(
      await (await alertRequest(new Request(url), f.env)).text(),
      /already confirmed/,
    );
    assert.equal(f.emails.length, 1, "confirmation does not send a campaign");
    assert.ok(
      [...f.records.values()].some((x) => x.includes('"status":"active"')),
    );
  } finally {
    f.restore();
  }
});
test("browser navigation and native form errors always return a readable HTML page", async () => {
  const f = fixture();
  try {
    for (const [request, env] of [
      [new Request("https://3ctrix.com/api/events/alerts"), f.env],
      [
        new Request(
          "https://3ctrix.com/api/events/alerts?action=confirm&token=bad",
        ),
        f.env,
      ],
      [new Request("https://3ctrix.com/api/events/newsletter"), {}],
      [
        new Request("https://3ctrix.com/api/events/newsletter", {
          method: "POST",
          headers: { Origin: "https://3ctrix.com", Accept: "text/html" },
          body: new URLSearchParams({ email: "invalid", consent: "on" }),
        }),
        f.env,
      ],
    ]) {
      const response = await alertRequest(
        request,
        env,
        request.url.includes("newsletter"),
      );
      assert.match(response.headers.get("Content-Type"), /text\/html/);
      const text = await response.text();
      assert.match(text, /<!doctype html>/);
      assert.match(text, /Back to events/);
      assert.ok(!text.includes('{"ok":false}'));
    }
    const api = await alertRequest(
      f.request({ ...f.payload, consent: false }),
      f.env,
    );
    assert.equal(api.status, 422);
    assert.match(api.headers.get("Content-Type"), /application\/json/);
  } finally {
    f.restore();
  }
});
