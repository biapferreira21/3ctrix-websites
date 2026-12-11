import { accountSession } from "./event-account.server.ts";
import {
  platformDB,
  platformReply,
  readPlatformBody,
  sameOrigin,
  requestLimit,
  protectedHash,
  PlatformError,
  type PlatformEnv,
} from "./event-platform.server.ts";
import {
  analyticsActions,
  analyticsPath,
  analyticsDetails,
  type AnalyticsAction,
} from "./site-analytics.ts";
export type AnalyticsEnv = PlatformEnv & { SITE_ANALYTICS_SECRET?: string };
const empty = (status = 204) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function collectAnalytics(request: Request, env: AnalyticsEnv) {
  try {
    if (!sameOrigin(request)) return empty(403);
    if (
      request.headers.get("DNT") === "1" ||
      request.headers.get("Sec-GPC") === "1"
    )
      return empty();
    const ua = request.headers.get("User-Agent") || "";
    if (
      /bot|crawler|spider|headless|lighthouse|preview|facebookexternalhit/i.test(
        ua,
      )
    )
      return empty();
    if (!env.SITE_ANALYTICS_SECRET || env.SITE_ANALYTICS_SECRET.length < 32)
      return empty(503);
    const body = await readPlatformBody(request, 16384);
    if (
      !Array.isArray(body.events) ||
      body.events.length < 1 ||
      body.events.length > 20
    )
      return empty(422);
    const at = new Date().toISOString();
    const ip = request.headers.get("CF-Connecting-IP");
    const visitor = ip
      ? await protectedHash(
          env.SITE_ANALYTICS_SECRET,
          "analytics|" + at.slice(0, 10) + "|" + ip + "|" + ua,
        )
      : null;
    let referrer = "Direct / unknown";
    try {
      const source = new URL(String(body.referrer));
      if (
        ["http:", "https:"].includes(source.protocol) &&
        source.origin !== new URL(request.url).origin &&
        !source.username &&
        !source.password
      )
        referrer = source.hostname.replace(/^www\./, "").slice(0, 100);
    } catch {}
    const country = (request as Request & { cf?: { country?: string } }).cf?.country || request.headers.get("CF-IPCountry") || "";
    const rows = [];
    for (const raw of body.events) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        return empty(422);
      const x = raw as Record<string, unknown>,
        path = analyticsPath(x.path);
      if (
        !analyticsActions.includes(x.action as AnalyticsAction) ||
        !path ||
        typeof x.id !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          x.id,
        )
      )
        return empty(422);
      rows.push({
        id: x.id,
        at,
        action: x.action,
        path,
        event_id:
          typeof x.eventId === "string" &&
          /^[a-zA-Z0-9._-]{1,100}$/.test(x.eventId)
            ? x.eventId
            : "",
        details: analyticsDetails(x.action as AnalyticsAction, x),
        visitor_hash: visitor,
        country:
          /^[A-Z]{2}$/.test(country) && !["XX", "T1"].includes(country)
            ? country
            : "",
        device: /ipad|tablet/i.test(ua)
          ? "Tablet"
          : /mobile|android|iphone/i.test(ua)
            ? "Mobile"
            : "Desktop",
        referrer,
      });
    }
    await requestLimit(request, env, "site-analytics", 5000);
    await platformDB(env, "analytics/collect", "POST", {}, { rows });
    return empty();
  } catch (e) {
    return empty(e instanceof PlatformError ? e.status : 503);
  }
}
export async function analyticsReport(request: Request, env: AnalyticsEnv) {
  try {
    if (!sameOrigin(request))
      return platformReply(
        { error: "Use the private analytics dashboard." },
        403,
      );
    const session = await accountSession(request, env);
    if (!session.user || !session.access)
      return platformReply(
        { error: "Sign in with the studio owner’s account." },
        401,
        session.headers,
      );
    const input = await readPlatformBody(request),
      days = Number(input.days);
    if (![1, 7, 30, 90].includes(days))
      return platformReply(
        { error: "Choose a valid date range." },
        422,
        session.headers,
      );
    const result = await platformDB(
      env,
      "analytics/report",
      "POST",
      {},
      { days, access_token: session.access },
    );
    return platformReply(result, 200, session.headers);
  } catch (e) {
    return platformReply(
      {
        error:
          e instanceof PlatformError && e.status === 403
            ? "Analytics is restricted to the studio owner."
            : "Analytics is temporarily unavailable.",
      },
      e instanceof PlatformError ? e.status : 503,
    );
  }
}
export const pruneSiteAnalytics = (env: PlatformEnv) =>
  platformDB(env, "analytics/prune", "POST", {}, {});
