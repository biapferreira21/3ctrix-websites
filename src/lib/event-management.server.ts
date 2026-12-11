import { accountSession } from "./event-account.server.ts";
import {
  platformDB,
  platformReply,
  readPlatformBody,
  sameOrigin,
  requestLimit,
  type PlatformEnv,
  PlatformError,
} from "./event-platform.server.ts";
import { clearLiveCatalogue } from "./event-catalogue-live.server.ts";
export async function managementRequest(request: Request, env: PlatformEnv) {
  try {
    if (request.method !== "POST")
      return platformReply({ error: "Method not allowed." }, 405);
    if (!sameOrigin(request))
      return platformReply({ error: "Use event management on 3C Trix." }, 403);
    const session = await accountSession(request, env);
    if (!session.user || !session.access)
      return platformReply(
        { error: "Sign in to manage events." },
        401,
        session.headers,
      );
    const body = await readPlatformBody(request, 1048576);
    if (
      !["access", "list", "save", "import", "uploadLogo"].includes(
        String(body.action),
      )
    )
      return platformReply({ error: "Unknown action." }, 422, session.headers);
    if (["save", "import", "uploadLogo"].includes(String(body.action)))
      await requestLimit(request, env, "event-management", 1000);
    const result = await platformDB(
      env,
      "catalogue/manage",
      "POST",
      {},
      { ...body, access_token: session.access },
    );
    if (["save", "import"].includes(String(body.action))) clearLiveCatalogue();
    return platformReply(result, 200, session.headers);
  } catch (e) {
    return platformReply(
      {
        error:
          e instanceof PlatformError && e.code !== "unavailable"
            ? e.code
            : "Event management is temporarily unavailable.",
      },
      e instanceof PlatformError ? e.status : 503,
    );
  }
}
