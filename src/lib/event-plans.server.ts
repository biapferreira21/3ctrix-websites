import { accountSession } from "./event-account.server.ts";
import {
  platformDB as db,
  platformCatalogue,
  platformReply as reply,
  PlatformError,
  readPlatformBody,
  requestLimit,
  sameOrigin,
  type PlatformEnv,
} from "./event-platform.server.ts";
import type { DirectoryEvent } from "./events.ts";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const eventsFor = async (env: PlatformEnv, ids: string[]) =>
  (await platformCatalogue<DirectoryEvent>(env))
    .filter((e) => ids.includes(e.id))
    .map(
      ({
        id,
        slug,
        name,
        city,
        country,
        countryCode,
        start,
        end,
        topics,
        dateStatus,
      }) => ({
        id,
        slug,
        name,
        city,
        country,
        countryCode,
        start,
        end,
        topics,
        dateStatus,
      }),
    );
const own = (r: Record<string, unknown> | undefined) => ({
  eventIds: (r?.event_ids || []) as string[],
  shareURL: r?.share_token
    ? "https://3ctrix.com/events/plans?share=" + r.share_token
    : null,
  title: "My event plan",
});
export async function planRequest(request: Request, env: PlatformEnv) {
  try {
    const url = new URL(request.url),
      token = url.searchParams.get("share");
    if (request.method === "GET" && token) {
      if (!uuid.test(token))
        return reply({ error: "This plan is unavailable." }, 404);
      const r = (
        await db(env, "trix_event_plans", "GET", {
          share_token: "eq." + token,
          select: "title,shared_event_ids,shared_at",
          limit: "1",
        })
      )[0];
      if (!r)
        return reply(
          { error: "This shared plan is unavailable or has been revoked." },
          404,
        );
      return reply({
        shared: true,
        title: "An event plan to explore together",
        events: await eventsFor(env, r.shared_event_ids),
        sharedAt: r.shared_at,
      });
    }
    if (!["GET", "POST"].includes(request.method))
      return reply({ error: "Method not allowed." }, 405);
    if (request.method === "POST" && !sameOrigin(request))
      return reply({ error: "Please use your event plan on 3C Trix." }, 403);
    const s = await accountSession(request, env);
    if (!s.user)
      return reply(
        { error: "Sign in to save your event plan.", code: "login_required" },
        401,
        s.headers,
      );
    if (!s.user.profileComplete)
      return reply(
        {
          error: "Complete your profile to save a plan.",
          code: "profile_required",
        },
        403,
        s.headers,
      );
    if (request.method === "GET") {
      const r = (
        await db(env, "trix_event_plans", "GET", {
          user_id: "eq." + s.user.id,
          select: "event_ids,share_token,title",
          limit: "1",
        })
      )[0];
      const plan = own(r);
      return reply(
        { ...plan, events: await eventsFor(env, plan.eventIds) },
        200,
        s.headers,
      );
    }
    const data = await readPlatformBody(request);
    if (!["add", "remove", "publish", "revoke"].includes(String(data.action)))
      return reply({ error: "Unknown plan action." }, 422, s.headers);
    if (
      ["add", "remove"].includes(String(data.action)) &&
      !(await platformCatalogue<DirectoryEvent>(env)).some(
        (e) => e.id === data.eventId,
      )
    )
      return reply({ error: "Event not found." }, 404, s.headers);
    await requestLimit(request, env, "event-plan", 150);
    const rows = await db(
      env,
      "rpc/trix_edit_event_plan",
      "POST",
      {},
      {
        p_user: s.user.id,
        p_action: data.action,
        p_event: data.eventId || null,
      },
    );
    const plan = own(rows[0]);
    return reply(
      { ...plan, events: await eventsFor(env, plan.eventIds) },
      200,
      s.headers,
    );
  } catch (e) {
    return reply(
      {
        error:
          e instanceof PlatformError && e.status === 429
            ? e.code
            : "Your event plan is temporarily unavailable. Please try again.",
      },
      e instanceof PlatformError && e.status === 429 ? 429 : 503,
    );
  }
}
