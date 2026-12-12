import { getCloudflareContext } from "@opennextjs/cloudflare";
import { liveCatalogue } from "@/lib/event-catalogue-live.server";
import type { PlatformEnv } from "@/lib/event-platform.server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(
      await liveCatalogue(getCloudflareContext().env as unknown as PlatformEnv),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public catalogue request failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json(
      { error: "The catalogue is temporarily unavailable. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
