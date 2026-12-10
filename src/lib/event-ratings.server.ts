import {
  ratingQuestions,
  ratingSubject,
  type RatingScores,
  type RatingSummary,
  type RatedEvent,
} from "./event-ratings.ts";
import { accountSession } from "./event-account.server.ts";
import {
  platformDB as db,
  platformCatalogue,
  platformReply as reply,
  PlatformError,
  readPlatformBody,
  requestLimit,
  sameOrigin,
  protectedHash,
  type PlatformEnv,
} from "./event-platform.server.ts";
export type RatingsEnv = PlatformEnv;
const summary = (
  r: Record<string, unknown> | undefined,
): RatingSummary | null =>
  r
    ? {
        count: Number(r.review_count),
        effectiveCount: Number(r.effective_count),
        mean: Number(r.mean),
        dimensions: r.dimensions as RatingSummary["dimensions"],
      }
    : null;
const select = "subject_key,review_count,effective_count,mean,dimensions";
async function one(env: RatingsEnv, subject: string) {
  return summary(
    (
      await db(env, "trix_member_rating_summary", "GET", {
        subject_key: "eq." + subject,
        select,
        limit: "1",
      })
    )[0],
  );
}
export async function ratingRequest(request: Request, env: RatingsEnv) {
  try {
    const url = new URL(request.url);
    if (request.method === "GET" && !url.searchParams.has("event")) {
      const summaries: Record<string, RatingSummary> = {};
      for (let offset = 0; ; offset += 500) {
        const rows = await db(env, "trix_member_rating_summary", "GET", {
          select,
          order: "subject_key.asc",
          offset: String(offset),
          limit: "500",
        });
        for (const r of rows) summaries[r.subject_key] = summary(r)!;
        if (rows.length < 500) break;
      }
      return reply({ summaries }, 200, {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=30",
      });
    }
    if (!["GET", "POST", "DELETE"].includes(request.method))
      return reply({ error: "Method not allowed." }, 405);
    if (request.method !== "GET" && !sameOrigin(request))
      return reply(
        { error: "Please rate this event on the 3C Trix website." },
        403,
      );
    const data =
      request.method === "GET" ? {} : await readPlatformBody(request);
    const id =
      request.method === "GET" ? url.searchParams.get("event") : data.eventId;
    const event = (await platformCatalogue<RatedEvent>(env)).find(
      (e) => e.id === id,
    );
    if (!event) return reply({ error: "Event not found." }, 404);
    const subject = ratingSubject(event),
      s = await accountSession(request, env);
    const ownQuery = {
      subject_key: "eq." + subject,
      user_id: "eq." + s.user?.id,
      select: ratingQuestions.map((q) => q.key).join(","),
      limit: "1",
    };
    if (request.method === "GET") {
      const own = s.user
        ? (await db(env, "trix_event_ratings", "GET", ownQuery))[0]
        : null;
      return reply(
        {
          summary: await one(env, subject),
          mine: own
            ? {
                scores: Object.fromEntries(
                  ratingQuestions.map((q) => [q.key, own[q.key]]),
                ),
              }
            : null,
        },
        200,
        s.headers,
      );
    }
    if (!s.user)
      return reply(
        { error: "Sign in to rate this event.", code: "login_required" },
        401,
        s.headers,
      );
    if (!s.user.profileComplete)
      return reply(
        {
          error: "Add your first name and surname to continue.",
          code: "profile_required",
        },
        403,
        s.headers,
      );
    if (request.method === "DELETE") {
      await db(env, "trix_event_ratings", "DELETE", {
        subject_key: "eq." + subject,
        user_id: "eq." + s.user.id,
      });
      return reply(
        { summary: await one(env, subject), mine: null },
        200,
        s.headers,
      );
    }
    if (data.attended !== true)
      return reply(
        { error: "Please confirm you have attended this event." },
        422,
        s.headers,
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
        s.headers,
      );
    await requestLimit(request, env, "rating-rate", 40);
    if (!env.EVENT_RATINGS_SECRET) throw new PlatformError(503, "unavailable");
    await db(
      env,
      "rpc/trix_save_member_rating",
      "POST",
      {},
      {
        p_subject: subject,
        p_event: event.id,
        p_user: s.user.id,
        p_rater: await protectedHash(
          env.EVENT_RATINGS_SECRET,
          "member-rating:" + s.user.id,
        ),
        p_scores: scores,
      },
    );
    return reply(
      {
        summary: await one(env, subject),
        mine: { scores: scores as RatingScores },
      },
      200,
      s.headers,
    );
  } catch (e) {
    return reply(
      {
        error:
          e instanceof PlatformError && e.status === 429
            ? e.code
            : "Ratings are temporarily unavailable. Please try again.",
      },
      e instanceof PlatformError && e.status === 429 ? 429 : 503,
    );
  }
}
export async function pruneEventRatings(env: RatingsEnv) {
  await db(env, "rpc/trix_prune_member_ratings", "POST", {}, {});
}
