import { getCloudflareContext } from "@opennextjs/cloudflare";
import { accountRequest } from "@/lib/event-account.server";
import type { PlatformEnv } from "@/lib/event-platform.server";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  try {
    return await accountRequest(
      request,
      getCloudflareContext().env as unknown as PlatformEnv,
    );
  } catch {
    return Response.json(
      { error: "Accounts are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const GET = handle;
export const POST = handle;
