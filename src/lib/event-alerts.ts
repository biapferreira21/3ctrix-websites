export interface EventKV {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options: { prefix: string; cursor?: string; limit?: number }): Promise<{
    keys: { name: string }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}
export type AlertEnv = {
  EVENTS_STORE?: EventKV;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  RESEND_API_KEY?: string;
  CONTACT_FROM_EMAIL?: string;
};
type Subscription = {
  id: string;
  email: string;
  eventId: string;
  name: string;
  status: "pending" | "active" | "notified";
  createdAt: string;
  unsubscribe: string;
  index: string;
  confirmKey: string;
};
const origin = "https://3ctrix.com";
const ttl = 730 * 86400;
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
const nonce = () => crypto.randomUUID() + crypto.randomUUID();
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function subscriptionPage(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><title>${escape(title)} | 3C Trix</title><style>html{background:#f7f6f0;color-scheme:light}body{font:16px/1.7 system-ui;max-width:620px;margin:8vh auto;padding:24px;color:#123626;background:#f7f6f0}header{font-weight:700;border-bottom:1px solid #d5dacd;padding-bottom:18px;margin-bottom:32px}button,a{color:inherit}button{font:inherit;background:#1e543a;color:white;border:0;border-radius:6px;padding:12px 20px;cursor:pointer}h1{font-size:clamp(26px,6vw,36px);line-height:1.2}p{overflow-wrap:anywhere}footer{margin-top:32px}</style></head><body><header>3C Trix / Events</header><main><h1>${escape(title)}</h1>${body}</main><footer><a href="/events#newsletter">Back to events</a></footer></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
        // Native same-origin form POSTs need their Origin header. no-referrer
        // turns it into "null" in Chromium and breaks the confirmation check.
        "Referrer-Policy": "same-origin",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}
async function catalogue(env: AlertEnv) {
  if (!env.ASSETS) throw Error("assets-unavailable");
  const r = await env.ASSETS.fetch(
    new Request(origin + "/events/catalogue.json"),
  );
  if (!r.ok) throw Error("catalogue-unavailable");
  return (await r.json()) as {
    id: string;
    aliasIds?: string[];
    name: string;
    start: string;
    end: string;
    dateStatus: string;
    website: string;
  }[];
}
async function send(
  env: AlertEnv,
  to: string,
  subject: string,
  text: string,
  id: string,
) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": id,
    },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL || "3C Trix Events <contact@3ctrix.com>",
      to: [to],
      subject,
      text,
    }),
  });
  if (!r.ok) throw Error("email-delivery-unavailable");
}
export async function alertRequest(
  request: Request,
  env: AlertEnv,
  newsletter = false,
): Promise<Response> {
  const response = await handleAlertRequest(request, env, newsletter);
  return subscriptionResponse(request, response);
}
export async function subscriptionResponse(
  request: Request,
  response: Response,
) {
  const navigation =
    request.method === "GET" ||
    request.headers.get("Accept")?.includes("text/html") ||
    request.headers
      .get("Content-Type")
      ?.includes("application/x-www-form-urlencoded");
  if (
    !navigation ||
    !response.headers.get("Content-Type")?.includes("application/json")
  )
    return response;
  const data = (await response.json()) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  return subscriptionPage(
    data.ok ? "Check your inbox" : "Subscription unavailable",
    `<p>${escape(data.message || data.error || "Please return to events and request a new subscription link.")}</p>`,
    response.status,
  );
}
async function handleAlertRequest(
  request: Request,
  env: AlertEnv,
  newsletter: boolean,
): Promise<Response> {
  const store = env.EVENTS_STORE;
  if (!store || !env.RESEND_API_KEY || !env.ASSETS)
    return json(
      {
        ok: false,
        error:
          "Email alerts are temporarily unavailable. Please try again later.",
      },
      503,
    );
  const url = new URL(request.url);
  let data: Record<string, unknown> = {};
  if (request.method === "POST") {
    const text = await request.text();
    if (text.length > 4000)
      return json({ ok: false, error: "Request is too large." }, 413);
    try {
      const nativeForm = request.headers
        .get("Content-Type")
        ?.includes("application/x-www-form-urlencoded");
      data = nativeForm
        ? Object.fromEntries(new URLSearchParams(text))
        : JSON.parse(text);
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw Error("invalid-payload");
      if (nativeForm) data.consent = data.consent === "on";
    } catch {
      return json(
        {
          ok: false,
          error:
            "Invalid request. Please return to the events page and try again.",
        },
        400,
      );
    }
  }
  const action = url.searchParams.get("action") || data.action;
  if (action === "confirm" || action === "unsubscribe") {
    let token = url.searchParams.get("token") || "";
    if (request.method === "POST") token = String(data.token || token);
    if (!/^[a-z0-9-]{60,100}$/i.test(token))
      return subscriptionPage(
        "Link unavailable",
        "<p>This link is invalid or has expired.</p>",
        400,
      );
    const key =
        (action === "confirm" ? "confirm:" : "unsubscribe:") +
        (await hash(token)),
      ident = await store.get(key),
      raw = ident && (await store.get("alert:" + ident));
    if (!raw)
      return subscriptionPage(
        "Link unavailable",
        "<p>This alert may already have been confirmed or removed.</p>",
        410,
      );
    const record = JSON.parse(raw) as Subscription;
    if (action === "confirm" && record.status !== "pending")
      return subscriptionPage(
        "Your subscription is already confirmed",
        "<p>You are subscribed. There is nothing else to do.</p>",
      );
    if (request.method === "GET")
      return subscriptionPage(
        action === "confirm"
          ? record.eventId === "__newsletter"
            ? "Confirm your newsletter subscription"
            : "Confirm your date alert"
          : "Unsubscribe from this alert",
        `<p>${escape(record.name)}</p><p>${action === "confirm" ? (record.eventId === "__newsletter" ? "Confirm your subscription to occasional 3C Trix event updates." : "We will email you once when confirmed dates are added to the 3C Trix directory.") : "This removes your email address from this subscription."}</p><form method="post" action="/api/events/alerts?action=${action}"><input type="hidden" name="action" value="${action}"><input type="hidden" name="token" value="${escape(token)}"><button type="submit">${action === "confirm" ? (record.eventId === "__newsletter" ? "Confirm subscription" : "Confirm email alert") : "Unsubscribe"}</button></form>`,
      );
    if (request.method !== "POST") return json({ ok: false }, 405);
    const suppliedOrigin = request.headers.get("Origin");
    if (suppliedOrigin && suppliedOrigin !== url.origin)
      return json(
        {
          ok: false,
          error:
            "Please reopen the link in your email and confirm on the 3C Trix page.",
        },
        403,
      );
    if (action === "confirm") {
      record.status = "active";
      await store.put(
        "unsubscribe:" + (await hash(record.unsubscribe)),
        record.id,
        { expirationTtl: ttl },
      );
      await store.put(record.index, record.id, { expirationTtl: ttl });
      await store.put("alert:" + record.id, JSON.stringify(record), {
        expirationTtl: ttl,
      });
      return subscriptionPage(
        record.eventId === "__newsletter"
          ? "Your newsletter subscription is active"
          : "Your date alert is active",
        record.eventId === "__newsletter"
          ? "<p>Your subscription is confirmed. You can unsubscribe using the link in your email.</p>"
          : "<p>We will email you once when this directory records confirmed dates. You can unsubscribe using the link in your email.</p>",
      );
    }
    await Promise.all(
      ["alert:" + record.id, record.index, record.confirmKey, key].map((k) =>
        store.delete(k),
      ),
    );
    return subscriptionPage(
      "You have unsubscribed",
      "<p>Your subscription and email address have been removed from this event alert.</p>",
    );
  }
  if (request.method !== "POST")
    return json(
      {
        ok: false,
        error:
          "This link is incomplete. Return to events to subscribe or request a new confirmation email.",
      },
      405,
    );
  if (request.headers.get("Origin") !== url.origin)
    return json(
      { ok: false, error: "Please submit this form from the events page." },
      403,
    );
  if (data._gotcha)
    return json({
      ok: true,
      message: "Check your email to confirm the alert.",
    });
  const email =
      typeof data.email === "string" ? data.email.trim().toLowerCase() : "",
    eventId = newsletter
      ? "__newsletter"
      : typeof data.eventId === "string"
        ? data.eventId
        : "";
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    eventId.length > 100 ||
    data.consent !== true
  )
    return json(
      {
        ok: false,
        error: "Enter a valid email address and agree to the date alert.",
      },
      422,
    );
  const isNewsletter = eventId === "__newsletter";
  const event = isNewsletter
    ? {
        id: "__newsletter",
        name: "3C Trix events newsletter",
        start: "",
        dateStatus: "tba",
      }
    : (await catalogue(env)).find(
        (e) => e.id === eventId || e.aliasIds?.includes(eventId),
      );
  if (!event) return json({ ok: false, error: "Event not found." }, 404);
  if (event.start && event.dateStatus === "confirmed")
    return json(
      {
        ok: false,
        error: "This event already has confirmed dates. Refresh its details.",
      },
      409,
    );
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const limitKey =
    "rate:" + (await hash(ip + new Date().toISOString().slice(0, 10)));
  const count = Number((await store.get(limitKey)) || 0);
  if (count >= 20)
    return json(
      { ok: false, error: "Too many requests. Please try again tomorrow." },
      429,
    );
  await store.put(limitKey, String(count + 1), { expirationTtl: 86400 });
  const index = "email-event:" + (await hash(email + "|" + event.id));
  const existing = await store.get(index);
  if (existing && (await store.get("alert:" + existing)))
    return json({
      ok: true,
      message:
        "If this alert is new, check your email to confirm it. Existing alerts stay active.",
    });
  const id = crypto.randomUUID(),
    confirm = nonce(),
    unsubscribe = nonce(),
    confirmKey = "confirm:" + (await hash(confirm)),
    record: Subscription = {
      id,
      email,
      eventId: event.id,
      name: event.name,
      status: "pending",
      createdAt: new Date().toISOString(),
      unsubscribe,
      index,
      confirmKey,
    };
  await store.put("alert:" + id, JSON.stringify(record), {
    expirationTtl: 14 * 86400,
  });
  await store.put(confirmKey, id, { expirationTtl: 14 * 86400 });
  await store.put("unsubscribe:" + (await hash(unsubscribe)), id, {
    expirationTtl: ttl,
  });
  await store.put(index, id, { expirationTtl: 14 * 86400 });
  try {
    await send(
      env,
      email,
      (isNewsletter
        ? "Confirm your newsletter subscription — "
        : "Confirm your date alert — ") + event.name,
      `${isNewsletter ? "You requested the 3C Trix events newsletter." : "You requested an email when 3C Trix records confirmed dates for " + event.name + "."}\n\nConfirm the subscription:\n${origin}/api/events/alerts?action=confirm&token=${confirm}\n\nThis link expires in 14 days. If you did not request this, do not confirm it.\n\nRemove this alert:\n${origin}/api/events/alerts?action=unsubscribe&token=${unsubscribe}`,
      id,
    );
  } catch {
    await Promise.all(
      [
        "alert:" + id,
        confirmKey,
        "unsubscribe:" + (await hash(unsubscribe)),
        index,
      ].map((k) => store.delete(k)),
    );
    return json(
      {
        ok: false,
        error: "The confirmation email could not be sent. Please try again.",
      },
      502,
    );
  }
  return json({
    ok: true,
    message: isNewsletter
      ? "Check your email to confirm your newsletter subscription."
      : "Check your email and confirm the alert. We will notify you once when confirmed dates are added to this directory.",
  });
}
export async function notifyConfirmedDates(env: AlertEnv) {
  if (!env.EVENTS_STORE || !env.RESEND_API_KEY || !env.ASSETS) return;
  const store = env.EVENTS_STORE,
    events = await catalogue(env);
  let cursor: string | undefined,
    done = false;
  do {
    const page = await store.list({ prefix: "alert:", cursor, limit: 100 });
    for (const key of page.keys) {
      const raw = await store.get(key.name);
      if (!raw) continue;
      const record = JSON.parse(raw) as Subscription;
      if (record.status !== "active") continue;
      const event = events.find(
        (e) => e.id === record.eventId || e.aliasIds?.includes(record.eventId),
      );
      if (!event?.start || event.dateStatus !== "confirmed") continue;
      if ((event.end || event.start) < new Date().toISOString().slice(0, 10)) {
        await Promise.all(
          [
            key.name,
            record.index,
            record.confirmKey,
            "unsubscribe:" + (await hash(record.unsubscribe)),
          ].map((k) => store.delete(k)),
        );
        continue;
      }
      try {
        await send(
          env,
          record.email,
          "Dates confirmed — " + event.name,
          `${event.name}\n\nConfirmed dates recorded in 3C Trix: ${event.start}${event.end && event.end !== event.start ? " to " + event.end : ""}.\n\nView details:\n${origin}/events?event=${encodeURIComponent(event.id)}\n\nVerify the current programme and booking conditions with the organiser:\n${event.website}\n\nThis is the one date-confirmation email you requested.\nUnsubscribe and remove your details:\n${origin}/api/events/alerts?action=unsubscribe&token=${record.unsubscribe}`,
          "dates-" + record.id + "-" + event.start,
        );
        record.status = "notified";
        await store.put(key.name, JSON.stringify(record), {
          expirationTtl: 30 * 86400,
        });
        await store.put(record.index, record.id, { expirationTtl: 30 * 86400 });
        await store.put(
          "unsubscribe:" + (await hash(record.unsubscribe)),
          record.id,
          { expirationTtl: 30 * 86400 },
        );
      } catch {
        console.error(
          "A date alert could not be delivered; it will be retried.",
        );
      }
    }
    cursor = page.cursor;
    done = page.list_complete;
  } while (!done);
}
