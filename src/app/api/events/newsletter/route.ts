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
    return await alertRequest(request, env, true);
  } catch {
    return subscriptionResponse(
      request,
      Response.json(
        {
          ok: false,
          error:
            "Newsletter sign-up is temporarily unavailable. Please try again.",
        },
        { status: 503 },
      ),
    );
  }
}
export const POST = handle;
export const GET = handle;
