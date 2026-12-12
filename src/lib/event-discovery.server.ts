import "server-only";
import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { readEventSnapshot } from "./event-catalogue.server";
import { ratingRequest } from "./event-ratings.server";
import { withEventRatings, type RatingSummary } from "./event-ratings";
import type { PlatformEnv } from "./event-platform.server";
let ratingsCache:
  | {
      key: string;
      expires: number;
      value: Promise<Record<string, RatingSummary>>;
    }
  | undefined;
async function ratings() {
  const env = getCloudflareContext().env as unknown as PlatformEnv,
    key = env.SUPABASE_SUBSCRIPTIONS_GATEWAY || "";
  if (ratingsCache?.key === key && ratingsCache.expires > Date.now())
    return ratingsCache.value;
  const value = ratingRequest(
    new Request("https://3ctrix.com/api/events/ratings"),
    env,
  )
    .then(async (r) =>
      r.ok
        ? ((await r.json()) as { summaries: Record<string, RatingSummary> })
            .summaries
        : {},
    )
    .catch(() => ({}));
  ratingsCache = { key, expires: Date.now() + 30000, value };
  return value;
}
export const readDiscoverySnapshot = cache(async () => {
  const [snapshot, summaries] = await Promise.all([
    readEventSnapshot(),
    ratings(),
  ]);
  return { ...snapshot, events: withEventRatings(snapshot.events, summaries) };
});
