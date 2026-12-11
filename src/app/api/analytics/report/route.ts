import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  analyticsReport,
  type AnalyticsEnv,
} from "@/lib/site-analytics.server";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    return await analyticsReport(
      request,
      getCloudflareContext().env as unknown as AnalyticsEnv,
    );
  } catch {
    return Response.json(
      { error: "Analytics is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
