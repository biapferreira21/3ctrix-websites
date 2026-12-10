import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  accountRequest,
  accountConfirmation,
} from "../src/lib/event-account.server.ts";
import { ratingRequest } from "../src/lib/event-ratings.server.ts";
import { planRequest } from "../src/lib/event-plans.server.ts";
import { ratingQuestions, ratingSubject } from "../src/lib/event-ratings.ts";
function fixture() {
  const original = globalThis.fetch,
    accounts = new Map(),
    tokens = new Map(),
    refreshes = new Map(),
    links = new Map(),
    ratings = new Map(),
    plans = new Map(),
    kv = new Map(),
    emails = [];
  const events = [
    {
      id: "xl-1",
      slug: "test-one",
      name: "Test One",
      city: "Lisbon",
      country: "Portugal",
      countryCode: "PT",
      topics: ["AI"],
      start: "2027-01-01",
      end: "2027-01-02",
    },
    {
      id: "xl-2",
      slug: "test-two",
      name: "Test Two",
      city: "Porto",
      country: "Portugal",
      countryCode: "PT",
      topics: ["Tech"],
      start: "2027-02-01",
      end: "2027-02-01",
    },
  ];
  const env = {
    SUPABASE_SUBSCRIPTIONS_GATEWAY:
      "https://test.supabase.co/functions/v1/trix-subscriptions",
    SUPABASE_SUBSCRIPTIONS_TOKEN: "server-only",
    EVENT_RATINGS_SECRET: "private-rating-secret-with-at-least-32-characters",
    RESEND_API_KEY: "mail-mocked",
    ASSETS: {
      async fetch() {
        return Response.json(events);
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
  const fail = (status, error) => Response.json({ error }, { status });
  const authData = (a, newSession = false) => {
    const data = {
      user: { id: a.id, email: a.email },
      profile: {
        first_name: a.firstName,
        last_name: a.lastName,
        phone: a.phone,
        country: a.country,
      },
    };
    if (newSession) {
      const access = "access-" + crypto.randomUUID(),
        refresh = "refresh-" + crypto.randomUUID();
      tokens.set(access, a);
      refreshes.set(refresh, a);
      data.session = {
        access_token: access,
        refresh_token: refresh,
        expires_in: 3600,
      };
    }
    return data;
  };
  globalThis.fetch = async (target, options = {}) => {
    const u = new URL(target),
      resource = u.pathname.replace("/functions/v1/trix-subscriptions/", ""),
      body = options.body ? JSON.parse(options.body) : {};
    if (u.hostname === "api.resend.com") {
      emails.push(body);
      return Response.json({ id: "mocked" });
    }
    assert.equal(options.headers["x-trix-subscription-key"], "server-only");
    if (resource.startsWith("auth/")) {
      const action = resource.slice(5);
      if (action === "register") {
        let a = accounts.get(body.email);
        if (a?.verified) return Response.json({ alreadyRegistered: true });
        if (!a) {
          a = { ...body, id: crypto.randomUUID(), verified: false };
          accounts.set(a.email, a);
        }
        const hash = createHash("sha256")
          .update(crypto.randomUUID())
          .digest("hex");
        links.set(hash, a);
        return Response.json({ token_hash: hash, type: "signup" });
      }
      if (action === "verify") {
        const a = links.get(body.token_hash);
        if (!a) return fail(403, "auth_error");
        links.delete(body.token_hash);
        a.verified = true;
        return Response.json(authData(a, true));
      }
      if (action === "login") {
        const a = accounts.get(body.email);
        if (!a || a.password !== body.password)
          return fail(400, "invalid_credentials");
        if (!a.verified) return fail(401, "email_not_confirmed");
        return Response.json(authData(a, true));
      }
      if (action === "refresh") {
        const a = refreshes.get(body.refresh_token);
        return a ? Response.json(authData(a, true)) : fail(401, "auth_error");
      }
      const a = tokens.get(body.access_token);
      if (action === "user")
        return a ? Response.json(authData(a)) : fail(401, "auth_error");
      if (action === "logout") {
        if (a) {
          for (const [k, v] of tokens) if (v === a) tokens.delete(k);
          for (const [k, v] of refreshes) if (v === a) refreshes.delete(k);
        }
        return Response.json({ ok: true });
      }
      if (action === "recover") {
        const a = accounts.get(body.email);
        if (!a) return Response.json({ unavailable: true });
        const hash = createHash("sha256")
          .update(crypto.randomUUID())
          .digest("hex");
        links.set(hash, a);
        return Response.json({ token_hash: hash, type: "recovery" });
      }
      if (!a) return fail(401, "auth_error");
      if (action === "profile") {
        Object.assign(a, {
          firstName: body.firstName,
          lastName: body.lastName,
          phone: body.phone,
          country: body.country,
        });
        return Response.json(authData(a));
      }
      if (action === "password") {
        a.password = body.password;
        return Response.json({ ok: true });
      }
    }
    if (resource === "rpc/trix_save_member_rating") {
      assert.ok(body.p_user);
      assert.equal(body.p_year, undefined);
      ratings.set(body.p_subject + ":" + body.p_user, {
        subject_key: body.p_subject,
        user_id: body.p_user,
        ...body.p_scores,
      });
      return Response.json(null);
    }
    if (resource === "trix_event_ratings") {
      const key =
        u.searchParams.get("subject_key").slice(3) +
        ":" +
        u.searchParams.get("user_id").slice(3);
      if (options.method === "DELETE") {
        ratings.delete(key);
        return Response.json([]);
      }
      return Response.json(ratings.has(key) ? [ratings.get(key)] : []);
    }
    if (resource === "trix_member_rating_summary") {
      const all = [
        ...new Set([...ratings.values()].map((r) => r.subject_key)),
      ].map((subject) => {
        const rows = [...ratings.values()].filter(
          (r) => r.subject_key === subject,
        );
        let points = 0,
          coverage = 0;
        for (const row of rows)
          for (const q of ratingQuestions)
            if (typeof row[q.key] === "number") {
              points += row[q.key] * q.weight;
              coverage += q.weight;
            }
        return {
          subject_key: subject,
          review_count: rows.length,
          effective_count: coverage / 100,
          mean: points / coverage,
          dimensions: {},
        };
      });
      return Response.json(
        u.searchParams.has("subject_key")
          ? all.filter(
              (r) =>
                r.subject_key === u.searchParams.get("subject_key").slice(3),
            )
          : all,
      );
    }
    if (resource === "rpc/trix_edit_event_plan") {
      let p = plans.get(body.p_user);
      if (!p) {
        p = {
          user_id: body.p_user,
          event_ids: [],
          title: "My event plan",
          share_token: null,
          shared_event_ids: [],
        };
        plans.set(body.p_user, p);
      }
      if (body.p_action === "add" && !p.event_ids.includes(body.p_event))
        p.event_ids.push(body.p_event);
      if (body.p_action === "remove")
        p.event_ids = p.event_ids.filter((e) => e !== body.p_event);
      if (body.p_action === "publish") {
        p.share_token ||= crypto.randomUUID();
        p.shared_event_ids = [...p.event_ids];
        p.shared_at = new Date().toISOString();
      }
      if (body.p_action === "revoke") {
        p.share_token = null;
        p.shared_event_ids = [];
      }
      return Response.json([p]);
    }
    if (resource === "trix_event_plans") {
      const p = u.searchParams.has("share_token")
        ? [...plans.values()].find(
            (p) => p.share_token === u.searchParams.get("share_token").slice(3),
          )
        : plans.get(u.searchParams.get("user_id").slice(3));
      return Response.json(p ? [p] : []);
    }
    throw Error("Unexpected mocked resource: " + resource);
  };
  const request = (
    path,
    method = "GET",
    body,
    cookie = "",
    origin = "https://3ctrix.com",
  ) =>
    new Request("https://3ctrix.com/api/events/" + path, {
      method,
      headers: {
        ...(method === "GET"
          ? {}
          : { Origin: origin, "Content-Type": "application/json" }),
        ...(cookie ? { Cookie: cookie } : {}),
        "CF-Connecting-IP": "203.0.113.1",
      },
      ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    });
  const signup = {
    action: "signup",
    firstName: "Jane",
    lastName: "Example",
    email: "jane@example.invalid",
    password: "ExamplePass123!",
    phone: "+351 910 000 000",
    country: "Portugal",
  };
  const cookies = (r) =>
    r.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
  async function registered(email = signup.email) {
    const data = { ...signup, email };
    const r = await accountRequest(request("account", "POST", data), env);
    assert.equal(r.status, 200);
    const url = emails
      .at(-1)
      .text.match(
        /https:\/\/3ctrix.com\/api\/events\/account\/confirm\?[^\s]+/,
      )[0];
    const u = new URL(url);
    const confirm = await accountConfirmation(
      new Request("https://3ctrix.com/api/events/account/confirm", {
        method: "POST",
        headers: { Origin: "https://3ctrix.com" },
        body: new URLSearchParams(u.searchParams),
      }),
      env,
    );
    assert.equal(confirm.status, 303);
    return { cookie: cookies(confirm), account: accounts.get(email), url };
  }
  return {
    env,
    accounts,
    tokens,
    ratings,
    plans,
    kv,
    emails,
    request,
    signup,
    cookies,
    registered,
    restore() {
      globalThis.fetch = original;
    },
  };
}
test("account registration validates names/contact/password, confirms explicitly and never returns credentials or writes personal data to KV", async () => {
  const f = fixture();
  try {
    for (const body of [
      { ...f.signup, firstName: "" },
      { ...f.signup, lastName: "" },
      { ...f.signup, password: "short" },
      { ...f.signup, phone: "invalid" },
      { ...f.signup, email: "bad" },
    ])
      assert.equal(
        (await accountRequest(f.request("account", "POST", body), f.env))
          .status,
        422,
      );
    assert.equal(f.accounts.size, 0);
    const sign = await accountRequest(
      f.request("account", "POST", f.signup),
      f.env,
    );
    assert.equal(sign.status, 200);
    assert.ok(!(await sign.text()).includes(f.signup.password));
    assert.equal(
      (
        await accountRequest(
          f.request("account", "POST", {
            action: "login",
            email: f.signup.email,
            password: f.signup.password,
          }),
          f.env,
        )
      ).status,
      401,
    );
    const url = f.emails[0].text.match(
      /https:\/\/3ctrix.com\/api\/events\/account\/confirm\?[^\s]+/,
    )[0];
    const get = await accountConfirmation(new Request(url), f.env);
    assert.equal(get.status, 200);
    assert.equal(
      f.accounts.get(f.signup.email).verified,
      false,
      "email scanners cannot confirm",
    );
    const post = () =>
      new Request("https://3ctrix.com/api/events/account/confirm", {
        method: "POST",
        headers: { Origin: "https://3ctrix.com" },
        body: new URLSearchParams(new URL(url).searchParams),
      });
    const confirmed = await accountConfirmation(post(), f.env);
    assert.equal(confirmed.status, 303);
    assert.ok(
      confirmed.headers
        .getSetCookie()
        .every(
          (c) =>
            c.includes("HttpOnly") &&
            c.includes("Secure") &&
            c.includes("SameSite=Lax"),
        ),
    );
    const current = await accountRequest(
      f.request("account", "GET", undefined, f.cookies(confirmed)),
      f.env,
    );
    const data = await current.json();
    assert.equal(data.user.firstName, "Jane");
    assert.equal(data.user.lastName, "Example");
    assert.equal(data.user.phone, f.signup.phone);
    assert.ok(!JSON.stringify(data).includes("access_token"));
    assert.ok(!JSON.stringify(data).includes(f.signup.password));
    assert.equal((await accountConfirmation(post(), f.env)).status, 410);
    assert.ok(
      [...f.kv.keys()].every(
        (k) => !k.includes("jane") && !k.includes("203.0.113.1"),
      ),
    );
    assert.ok([...f.kv.values()].every((v) => /^\d+$/.test(v)));
  } finally {
    f.restore();
  }
});
test("eight rating categories require login, use account ownership across devices, ignore year and isolate members", async () => {
  const f = fixture();
  try {
    assert.equal(ratingQuestions.length, 8);
    assert.equal(
      ratingQuestions.reduce((n, q) => n + q.weight, 0),
      100,
    );
    assert.ok(ratingQuestions.some((q) => q.key === "learning"));
    const body = {
      eventId: "xl-1",
      attended: true,
      scores: { venue: 0, speakers: 10, learning: 8 },
    };
    assert.equal(
      (await ratingRequest(f.request("ratings", "POST", body), f.env)).status,
      401,
    );
    assert.equal(
      (
        await ratingRequest(
          f.request("ratings", "POST", body, "__Host-trix-rater=legacy"),
          f.env,
        )
      ).status,
      401,
    );
    const a = await f.registered();
    let r = await ratingRequest(
      f.request(
        "ratings",
        "POST",
        { ...body, year: 1900, user_id: "forged" },
        a.cookie,
      ),
      f.env,
    );
    assert.equal(r.status, 200);
    assert.equal(f.ratings.size, 1);
    const row = [...f.ratings.values()][0];
    assert.equal(row.user_id, a.account.id);
    assert.equal(row.venue, 0);
    assert.equal(row.attended_year, undefined);
    const login = await accountRequest(
      f.request("account", "POST", {
        action: "login",
        email: f.signup.email,
        password: f.signup.password,
      }),
      f.env,
    );
    const secondDevice = f.cookies(login);
    assert.ok(
      (
        await (
          await ratingRequest(
            f.request("ratings?event=xl-1", "GET", undefined, secondDevice),
            f.env,
          )
        ).json()
      ).mine,
    );
    await ratingRequest(
      f.request(
        "ratings",
        "POST",
        { ...body, scores: { venue: 8, speakers: 8, learning: 8 } },
        secondDevice,
      ),
      f.env,
    );
    assert.equal(
      f.ratings.size,
      1,
      "same account on another device replaces review",
    );
    const b = await f.registered("other@example.invalid");
    assert.equal(
      (
        await (
          await ratingRequest(
            f.request("ratings?event=xl-1", "GET", undefined, b.cookie),
            f.env,
          )
        ).json()
      ).mine,
      null,
    );
    await ratingRequest(
      f.request(
        "ratings",
        "DELETE",
        { eventId: "xl-1", user_id: a.account.id },
        b.cookie,
      ),
      f.env,
    );
    assert.equal(f.ratings.size, 1, "another account cannot delete review");
    const aggregate = JSON.stringify(
      await (await ratingRequest(f.request("ratings"), f.env)).json(),
    );
    assert.ok(!aggregate.includes(a.account.id));
    assert.ok(!aggregate.includes(f.signup.email));
    for (const scores of [
      { venue: 11, speakers: 1, learning: 1 },
      { venue: 1, speakers: 1 },
      { venue: 1, speakers: 1, learning: 1, admin: 10 },
    ])
      assert.equal(
        (
          await ratingRequest(
            f.request("ratings", "POST", { ...body, scores }, a.cookie),
            f.env,
          )
        ).status,
        422,
      );
    assert.equal(
      (
        await ratingRequest(
          f.request("ratings", "POST", body, a.cookie, "https://evil.invalid"),
          f.env,
        )
      ).status,
      403,
    );
    await ratingRequest(
      f.request("ratings", "DELETE", { eventId: "xl-1" }, a.cookie),
      f.env,
    );
    assert.equal(f.ratings.size, 0);
  } finally {
    f.restore();
  }
});
test("private plans publish explicit contact-free snapshots, stay isolated and can revoke old links", async () => {
  const f = fixture();
  try {
    assert.equal((await planRequest(f.request("plans"), f.env)).status, 401);
    const a = await f.registered();
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await planRequest(
            f.request(
              "plans",
              "POST",
              { action: "add", eventId: "xl-1" },
              a.cookie,
            ),
            f.env,
          )
        ).status,
        200,
      );
    const published = await (
      await planRequest(
        f.request("plans", "POST", { action: "publish" }, a.cookie),
        f.env,
      )
    ).json();
    assert.deepEqual(published.eventIds, ["xl-1"]);
    const share = new URL(published.shareURL).search;
    await planRequest(
      f.request("plans", "POST", { action: "add", eventId: "xl-2" }, a.cookie),
      f.env,
    );
    const publicView = await (
      await planRequest(f.request("plans" + share), f.env)
    ).json();
    assert.equal(publicView.events.length, 1);
    const text = JSON.stringify(publicView);
    assert.ok(
      !text.includes(a.account.id) &&
        !text.includes(f.signup.email) &&
        !text.includes("Jane") &&
        !text.includes("phone"),
    );
    const b = await f.registered("other@example.invalid");
    const own = await (
      await planRequest(f.request("plans", "GET", undefined, b.cookie), f.env)
    ).json();
    assert.deepEqual(own.eventIds, []);
    await planRequest(
      f.request("plans", "POST", { action: "revoke" }, a.cookie),
      f.env,
    );
    assert.equal(
      (await planRequest(f.request("plans" + share), f.env)).status,
      404,
    );
    assert.equal(
      (
        await planRequest(
          f.request(
            "plans",
            "POST",
            { action: "add", eventId: "unknown" },
            a.cookie,
          ),
          f.env,
        )
      ).status,
      404,
    );
  } finally {
    f.restore();
  }
});
test("recovery, expired access refresh and sign-out preserve private session handling", async () => {
  const f = fixture();
  try {
    const a = await f.registered();
    const oldToken = a.cookie.match(/trix-access=([^;]+)/)[1];
    f.tokens.delete(oldToken);
    const refreshed = await accountRequest(
      f.request("account", "GET", undefined, a.cookie),
      f.env,
    );
    assert.equal((await refreshed.json()).user.id, a.account.id);
    assert.ok(refreshed.headers.getSetCookie().length >= 2);
    const reset = await accountRequest(
      f.request("account", "POST", {
        action: "recover",
        email: f.signup.email,
      }),
      f.env,
    );
    assert.equal(reset.status, 200);
    const link = f.emails
      .at(-1)
      .text.match(
        /https:\/\/3ctrix.com\/api\/events\/account\/confirm\?[^\s]+/,
      )[0];
    const confirmed = await accountConfirmation(
      new Request("https://3ctrix.com/api/events/account/confirm", {
        method: "POST",
        headers: { Origin: "https://3ctrix.com" },
        body: new URLSearchParams(new URL(link).searchParams),
      }),
      f.env,
    );
    const password = await accountRequest(
      f.request(
        "account",
        "POST",
        { action: "password", password: "UpdatedPassword123!" },
        f.cookies(confirmed),
      ),
      f.env,
    );
    assert.equal(password.status, 200);
    assert.ok(
      password.headers.getSetCookie().every((c) => c.includes("Max-Age=0")),
    );
    const login = await accountRequest(
      f.request("account", "POST", {
        action: "login",
        email: f.signup.email,
        password: "UpdatedPassword123!",
      }),
      f.env,
    );
    assert.equal(login.status, 200);
    const out = await accountRequest(
      f.request("account", "POST", { action: "logout" }, f.cookies(login)),
      f.env,
    );
    assert.equal(out.status, 200);
    assert.ok(out.headers.getSetCookie().every((c) => c.includes("Max-Age=0")));
  } finally {
    f.restore();
  }
});
