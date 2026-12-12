import openNextWorker from "./.open-next/worker.js";
import { notifyConfirmedDates, type AlertEnv } from "./src/lib/event-alerts";
import {
  pruneEventRatings,
  type RatingsEnv,
} from "./src/lib/event-ratings.server";
import { liveCatalogue } from "./src/lib/event-catalogue-live.server";
import { pruneSiteAnalytics } from "./src/lib/site-analytics.server";
export * from "./.open-next/worker.js";
const worker = {
  ...openNextWorker,
  async fetch(request: Request, env: AlertEnv & RatingsEnv, ctx: unknown) {
    if (
      new URL(request.url).pathname === "/events/catalogue.json" &&
      env.EVENTS_CATALOGUE_STORAGE === "supabase"
    ) {
      try {
        return Response.json((await liveCatalogue(env)).events, {
          headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Access-Control-Allow-Origin": "*", "Link": '<https://3ctrix.com/events>; rel="canonical"' },
        });
      } catch {
        return Response.json(
          { error: "Catalogue temporarily unavailable." },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
    }
    return openNextWorker.fetch(request, env, ctx);
  },
  async scheduled(
    _controller: unknown,
    env: AlertEnv & RatingsEnv,
    ctx: { waitUntil(p: Promise<unknown>): void },
  ) {
    ctx.waitUntil(notifyConfirmedDates(env));
    ctx.waitUntil(pruneSiteAnalytics(env).catch(() => {
      console.error("Analytics retention task unavailable.");
    }));
    ctx.waitUntil(
      pruneEventRatings(env).catch(() => {
        console.error("Rating retention task unavailable.");
      }),
    );
  },
};
export default worker;
