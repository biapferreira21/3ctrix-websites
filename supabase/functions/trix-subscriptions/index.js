import { createSubscriptionGateway } from "./handler.mjs";
import config from "./auth-config.json" with { type: "json" };
// Supabase injects the project secret; it never leaves this runtime.
let projectKey;
try {
  projectKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
} catch {
  /* fail closed */
}
projectKey ||= Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
Deno.serve(
  createSubscriptionGateway({
    projectUrl: Deno.env.get("SUPABASE_URL"),
    projectKey,
    tokenHash: config.tokenHash,
  }),
);
