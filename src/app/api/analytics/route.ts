import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  collectAnalytics,
  type AnalyticsEnv,
} from "@/lib/site-analytics.server";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    return await collectAnalytics(
      request,
      getCloudflareContext().env as unknown as AnalyticsEnv,
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
