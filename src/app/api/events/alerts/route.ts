import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  alertRequest,
  subscriptionResponse,
  type AlertEnv,
} from "@/lib/event-alerts";
async function handle(request: Request) {
  let env: AlertEnv = {};
  try {
    env = getCloudflareContext().env as unknown as AlertEnv;
  } catch {}
  try {
    return await alertRequest(request, env);
  } catch {
    console.error("Event alert request failed.");
    return subscriptionResponse(
      request,
      Response.json(
        {
          ok: false,
          error: "Email alerts are temporarily unavailable. Please try again.",
        },
        { status: 503 },
      ),
    );
  }
}
export const POST = handle;
export const GET = handle;
