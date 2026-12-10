import { getCloudflareContext } from "@opennextjs/cloudflare";
import { metricRequest, type EventMetricsEnv } from "@/lib/event-metrics";
export async function POST(request: Request) {
  try {
    return await metricRequest(
      request,
      getCloudflareContext().env as unknown as EventMetricsEnv,
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
