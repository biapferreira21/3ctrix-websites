import { accountGateway } from "./accounts.mjs";
import { catalogueGateway } from "./catalogue.mjs";
import { analyticsGateway } from "./analytics.mjs";
// Server-to-server access is limited to subscription/rating tables and named
// rating RPCs. No CORS,
// browser sessions, event catalogue, arbitrary URLs, or general database proxy.
const tables = new Set([
  "trix_event_subscriptions",
  "trix_subscription_migrations",
  "trix_event_ratings",
  "trix_event_rating_summary",
  "trix_member_rating_summary",
  "trix_member_profiles",
  "trix_event_plans",
]);
const columns = new Set([
  "id",
  "email",
  "event_id",
  "event_name",
  "status",
  "created_at",
  "confirmed_at",
  "notified_at",
  "expires_at",
  "confirmation_hash",
  "confirmation_expires_at",
  "unsubscribe_hash",
  "unsubscribe_token",
  "email_event_hash",
  "consent_version",
  "source",
  "preferences",
  "source_digest",
  "records",
  "started_at",
  "completed_at",
  "subject_key",
  "rater_hash",
  "attended_year",
  "venue",
  "speakers",
  "networking",
  "exhibitors",
  "programme",
  "organisation",
  "value",
  "review_count",
  "effective_count",
  "mean",
  "dimensions",
  "first_year",
  "last_year",
  "user_id",
  "first_name",
  "last_name",
  "phone",
  "country",
  "learning",
  "event_ids",
  "share_token",
  "shared_event_ids",
  "shared_at",
  "title",
]);
const noCache = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const fail = (status) =>
  Response.json({ ok: false }, { status, headers: noCache });
export function createSubscriptionGateway({
  projectUrl,
  projectKey,
  tokenHash,
  transport = fetch,
}) {
  return async (request) => {
    try {
      if (!/^[a-f0-9]{64}$/.test(tokenHash || "") || !projectUrl || !projectKey)
        return fail(503);
      if (request.headers.has("Origin")) return fail(403);
      const token = request.headers.get("x-trix-subscription-key") || "";
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail(401);
      const actual = new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
      );
      const expected = Uint8Array.from(tokenHash.match(/../g), (v) =>
        parseInt(v, 16),
      );
      let difference = 0;
      for (let i = 0; i < actual.length; i++)
        difference |= actual[i] ^ expected[i];
      if (difference) return fail(401);
      const incoming = new URL(request.url);
      const analytics = incoming.pathname.match(/\/trix-subscriptions\/analytics\/(collect|report|prune)$/);
      if (analytics) return analyticsGateway(request, analytics[1], { projectUrl, projectKey, transport });
      const catalogue = incoming.pathname.match(
        /\/trix-subscriptions\/(catalogue(?:\/(?:manage|seed))?)$/,
      );
      if (catalogue)
        return catalogueGateway(request, catalogue[1], {
          projectUrl,
          projectKey,
          transport,
        });
      const account = incoming.pathname.match(
        /\/trix-subscriptions\/auth\/(register|login|refresh|user|logout|verify|recover|profile|password)$/,
      );
      if (account)
        return accountGateway(request, account[1], {
          projectUrl,
          projectKey,
          transport,
        });
      const match = incoming.pathname.match(
        /\/trix-subscriptions\/(rpc\/)?(trix_[a-z_]+)$/,
      );
      const rpc = !!match?.[1];
      const table = match?.[2];
      if (
        rpc
          ? ![
              "trix_save_member_rating",
              "trix_prune_member_ratings",
              "trix_edit_event_plan",
            ].includes(table)
          : !tables.has(table)
      )
        return fail(404);
      const method = request.method;
      if (!["GET", "POST", "PATCH", "DELETE"].includes(method))
        return fail(405);
      if (table === "trix_subscription_migrations" && method === "DELETE")
        return fail(403);
      if (rpc && (method !== "POST" || incoming.search)) return fail(405);
      if (
        ["trix_event_rating_summary", "trix_member_rating_summary"].includes(
          table,
        ) &&
        method !== "GET"
      )
        return fail(403);
      for (const [field, value] of incoming.searchParams) {
        if (field === "select") {
          if (value !== "*" && !value.split(",").every((c) => columns.has(c)))
            return fail(400);
        } else if (field === "order") {
          if (!["id.asc", "subject_key.asc"].includes(value)) return fail(400);
        } else if (field === "limit" || field === "offset") {
          if (
            !/^\d+$/.test(value) ||
            Number(value) > (field === "limit" ? 500 : 1000000)
          )
            return fail(400);
        } else if (field === "on_conflict") {
          if (!["id", "email_event_hash"].includes(value)) return fail(400);
        } else if (!columns.has(field) || !/^(eq|gt|lte|is)\./.test(value))
          return fail(400);
      }
      let body;
      if (["POST", "PATCH"].includes(method)) {
        if (Number(request.headers.get("content-length")) > 1048576)
          return fail(413);
        const reader = request.body?.getReader();
        const chunks = [];
        let length = 0;
        if (reader)
          for (;;) {
            const part = await reader.read();
            if (part.done) break;
            length += part.value.length;
            if (length > 1048576) {
              await reader.cancel();
              return fail(413);
            }
            chunks.push(part.value);
          }
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.length;
        }
        body = new TextDecoder().decode(bytes);
        const parsed = JSON.parse(body);
        if (!parsed || typeof parsed !== "object") return fail(400);
      }
      const target = new URL(
        "/rest/v1/" + (rpc ? "rpc/" : "") + table,
        projectUrl,
      );
      target.search = incoming.search;
      const headers = {
        apikey: projectKey,
        "Content-Type": "application/json",
      };
      if (projectKey.split(".").length === 3)
        headers.Authorization = "Bearer " + projectKey;
      const prefer = request.headers.get("Prefer");
      if (prefer) {
        if (
          !prefer
            .split(",")
            .every((p) =>
              [
                "return=minimal",
                "return=representation",
                "resolution=ignore-duplicates",
                "resolution=merge-duplicates",
              ].includes(p.trim()),
            )
        )
          return fail(400);
        headers.Prefer = prefer;
      }
      const response = await transport(target, {
        method,
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return fail(response.status >= 500 ? 503 : 502);
      return new Response(
        response.status === 204 ? null : await response.text(),
        {
          status: response.status,
          headers: noCache,
        },
      );
    } catch {
      return fail(503);
    }
  };
}
