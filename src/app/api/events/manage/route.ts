import { getCloudflareContext } from "@opennextjs/cloudflare";
import { managementRequest } from "@/lib/event-management.server";
import type { PlatformEnv } from "@/lib/event-platform.server";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    return await managementRequest(
      request,
      getCloudflareContext().env as unknown as PlatformEnv,
    );
  } catch {
    return Response.json(
      { error: "Event management is temporarily unavailable." },
      { status: 503 },
    );
  }
}
