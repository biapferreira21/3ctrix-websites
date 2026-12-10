import {
  ratingQuestions,
  ratingSubject,
  type RatingScores,
  type RatingSummary,
  type RatedEvent,
} from "./event-ratings.ts";
type RatingEvent = RatedEvent & { start: string };
export type RatingsEnv = {
  SUPABASE_SUBSCRIPTIONS_GATEWAY?: string;
  SUPABASE_SUBSCRIPTIONS_TOKEN?: string;
  EVENT_RATINGS_SECRET?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  EVENTS_STORE?: {
    get(key: string): Promise<string | null>;
    put(
      key: string,
      value: string,
      options: { expirationTtl: number },
    ): Promise<void>;
  };
};
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
const sign = async (secret: string, text: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
};
const cookieName = (request: Request) =>
  new URL(request.url).protocol === "https:"
    ? "__Host-trix-rater"
    : "trix-rater";
async function viewer(request: Request, secret: string) {
  const value =
    request.headers
      .get("Cookie")
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith(cookieName(request) + "="))
      ?.split("=")
      .slice(1)
      .join("=") || "";
  const [id, signature] = value.split(".");
  if (
    !/^[a-f0-9-]{36}$/.test(id || "") ||
    !/^[a-f0-9]{64}$/.test(signature || "")
  )
    return null;
  const expected = await sign(secret, "rating-cookie:v1:" + id);
  let different = 0;
  for (let i = 0; i < 64; i++)
    different |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  return different ? null : id;
}
async function db(
  env: RatingsEnv,
  resource: string,
  method = "GET",
  query: Record<string, string> = {},
  body?: unknown,
) {
  if (!env.SUPABASE_SUBSCRIPTIONS_GATEWAY || !env.SUPABASE_SUBSCRIPTIONS_TOKEN)
    throw Error("rating-storage-unavailable");
  const target = new URL(
    env.SUPABASE_SUBSCRIPTIONS_GATEWAY.replace(/\/$/, "") + "/" + resource,
  );
  if (target.protocol !== "https:" || target.username || target.password)
    throw Error("rating-storage-unavailable");
  for (const [k, v] of Object.entries(query)) target.searchParams.set(k, v);
  const response = await fetch(target, {
    method,
    headers: {
      "x-trix-subscription-key": env.SUPABASE_SUBSCRIPTIONS_TOKEN,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("rating-storage-unavailable");
  return response.status === 204 ? [] : await response.json();
}
const summary = (
  row: Record<string, unknown> | undefined,
): RatingSummary | null =>
  row
    ? {
        count: Number(row.review_count),
        effectiveCount: Number(row.effective_count),
        mean: Number(row.mean),
        dimensions: row.dimensions as RatingSummary["dimensions"],
        years: [Number(row.first_year), Number(row.last_year)],
      }
    : null;
const selectSummary =
  "subject_key,review_count,effective_count,mean,dimensions,first_year,last_year";
async function oneSummary(env: RatingsEnv, subject: string) {
  return summary(
    (
      await db(env, "trix_event_rating_summary", "GET", {
        subject_key: "eq." + subject,
        select: selectSummary,
        limit: "1",
      })
    )[0],
  );
}
const catalogueCache = new WeakMap<object, Promise<RatingEvent[]>>();
async function catalogue(env: RatingsEnv) {
  if (!env.ASSETS) throw Error("rating-catalogue-unavailable");
  const binding = env.ASSETS;
  let value = catalogueCache.get(binding);
  if (!value) {
    value = binding
      .fetch(new Request("https://3ctrix.com/events/catalogue.json"))
      .then(async (r) => {
        if (!r.ok) throw Error("rating-catalogue-unavailable");
        return (await r.json()) as RatingEvent[];
      });
    catalogueCache.set(binding, value);
    value.catch(() => catalogueCache.delete(binding));
  }
  return value;
}
const reply = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
export async function ratingRequest(request: Request, env: RatingsEnv) {
  try {
    const url = new URL(request.url);
    if (request.method === "GET" && !url.searchParams.has("event")) {
      const summaries: Record<string, RatingSummary> = {};
      for (let offset = 0; ; offset += 500) {
        const rows = await db(env, "trix_event_rating_summary", "GET", {
          select: selectSummary,
          order: "subject_key.asc",
          offset: String(offset),
          limit: "500",
        });
        for (const row of rows) summaries[row.subject_key] = summary(row)!;
        if (rows.length < 500) break;
      }
      return reply({ summaries }, 200, {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=30",
      });
    }
    if (!["GET", "POST", "DELETE"].includes(request.method))
      return reply({ error: "Method not allowed." }, 405);
    if (
      request.method !== "GET" &&
      (request.headers.get("Origin") !== url.origin ||
        request.headers.get("Sec-Fetch-Site") === "cross-site")
    )
      return reply(
        { error: "Please rate this event on the 3C Trix website." },
        403,
      );
    if (!env.EVENT_RATINGS_SECRET || env.EVENT_RATINGS_SECRET.length < 32)
      return reply({ error: "Ratings are temporarily unavailable." }, 503);
    let data: Record<string, unknown> = {};
    if (request.method !== "GET") {
      if (!request.headers.get("Content-Type")?.includes("application/json"))
        return reply({ error: "Use the event rating form." }, 415);
      const body = await request.text();
      if (body.length > 3000)
        return reply({ error: "Rating is too large." }, 413);
      try {
        data = JSON.parse(body);
      } catch {
        return reply({ error: "Please check your rating." }, 400);
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        return reply({ error: "Please check your rating." }, 400);
    }
    const id =
      request.method === "GET" ? url.searchParams.get("event") : data.eventId;
    const event = (await catalogue(env)).find((e) => e.id === id);
    if (!event) return reply({ error: "Event not found." }, 404);
    const subject = ratingSubject(event),
      secret = env.EVENT_RATINGS_SECRET;
    let viewerId = await viewer(request, secret);
    const raterHash = viewerId
      ? await sign(secret, "rating-owner:v1:" + viewerId)
      : null;
    const mineQuery = {
      subject_key: "eq." + subject,
      rater_hash: "eq." + raterHash,
      select: "attended_year," + ratingQuestions.map((q) => q.key).join(","),
      limit: "1",
    };
    if (request.method === "GET") {
      const own = raterHash
        ? (await db(env, "trix_event_ratings", "GET", mineQuery))[0]
        : null;
      return reply({
        summary: await oneSummary(env, subject),
        mine: own
          ? {
              year: own.attended_year,
              scores: Object.fromEntries(
                ratingQuestions.map((q) => [q.key, own[q.key]]),
              ),
            }
          : null,
      });
    }
    if (request.method === "DELETE") {
      if (raterHash)
        await db(env, "trix_event_ratings", "DELETE", {
          subject_key: "eq." + subject,
          rater_hash: "eq." + raterHash,
        });
      return reply({ summary: await oneSummary(env, subject), mine: null });
    }
    const year = data.year,
      currentYear = new Date().getUTCFullYear();
    if (
      data.attended !== true ||
      !Number.isInteger(year) ||
      Number(year) > currentYear ||
      Number(year) < currentYear - 3 ||
      (Number(year) === Number(event.start.slice(0, 4)) &&
        event.start > new Date().toISOString().slice(0, 10))
    )
      return reply(
        { error: "Choose a recent edition you have already attended." },
        422,
      );
    const scores = data.scores;
    if (
      !scores ||
      typeof scores !== "object" ||
      Array.isArray(scores) ||
      Object.keys(scores).some(
        (k) => !ratingQuestions.some((q) => q.key === k),
      ) ||
      Object.values(scores).some(
        (v) =>
          v !== null &&
          (!Number.isInteger(v) || Number(v) < 0 || Number(v) > 10),
      ) ||
      Object.values(scores).filter((v) => v !== null).length < 3
    )
      return reply(
        {
          error:
            "Rate at least 3 areas from 0 to 10. Skip anything you did not experience.",
        },
        422,
      );
    if (!env.EVENTS_STORE)
      return reply({ error: "Ratings are temporarily unavailable." }, 503);
    const ip = request.headers.get("CF-Connecting-IP") || "local";
    const key =
      "rating-rate:" +
      new Date().toISOString().slice(0, 10) +
      ":" +
      (await sign(secret, "rating-limit:v1:" + ip));
    const count = Number((await env.EVENTS_STORE.get(key)) || 0);
    if (count >= 40)
      return reply(
        { error: "Too many ratings today. Please try again tomorrow." },
        429,
      );
    await env.EVENTS_STORE.put(key, String(count + 1), {
      expirationTtl: 86400,
    });
    viewerId ||= crypto.randomUUID();
    await db(
      env,
      "rpc/trix_save_event_rating",
      "POST",
      {},
      {
        p_subject: subject,
        p_event: event.id,
        p_rater:
          raterHash || (await sign(secret, "rating-owner:v1:" + viewerId)),
        p_year: year,
        p_scores: scores,
      },
    );
    const signedCookie =
      viewerId + "." + (await sign(secret, "rating-cookie:v1:" + viewerId));
    return reply(
      {
        summary: await oneSummary(env, subject),
        mine: { year, scores: scores as RatingScores },
      },
      200,
      {
        "Set-Cookie": `${cookieName(request)}=${signedCookie}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${url.protocol === "https:" ? "; Secure" : ""}`,
      },
    );
  } catch {
    return reply(
      { error: "Ratings are temporarily unavailable. Please try again." },
      503,
    );
  }
}
export async function pruneEventRatings(env: RatingsEnv) {
  await db(env, "rpc/trix_prune_event_ratings", "POST", {}, {});
}
