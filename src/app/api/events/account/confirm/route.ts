import { getCloudflareContext } from "@opennextjs/cloudflare";
import { accountConfirmation } from "@/lib/event-account.server";
import type { PlatformEnv } from "@/lib/event-platform.server";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  try {
    return await accountConfirmation(
      request,
      getCloudflareContext().env as unknown as PlatformEnv,
    );
  } catch {
    return new Response("Account confirmation is temporarily unavailable.", {
      status: 503,
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
export const GET = handle;
export const POST = handle;
