import { getCloudflareContext } from "@opennextjs/cloudflare";
import { planRequest } from "@/lib/event-plans.server";
import type { PlatformEnv } from "@/lib/event-platform.server";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  try {
    return await planRequest(
      request,
      getCloudflareContext().env as unknown as PlatformEnv,
    );
  } catch {
    return Response.json(
      { error: "Your plan is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const GET = handle;
export const POST = handle;
