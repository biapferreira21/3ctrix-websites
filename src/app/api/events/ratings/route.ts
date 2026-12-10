import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ratingRequest, type RatingsEnv } from "@/lib/event-ratings.server";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  try {
    return await ratingRequest(
      request,
      getCloudflareContext().env as unknown as RatingsEnv,
    );
  } catch {
    return Response.json(
      { error: "Ratings are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
