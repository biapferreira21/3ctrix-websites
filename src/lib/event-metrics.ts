export type EventMetricsEnv = {
  EVENTS_STORE?: {
    put(
      key: string,
      value: string,
      options: { expirationTtl: number; metadata: Record<string, string> },
    ): Promise<void>;
  };
};
export async function metricRequest(request: Request, env: EventMetricsEnv) {
  const reply = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return reply(403);
  if (request.headers.get("DNT") === "1" || request.headers.get("Sec-GPC") === "1") return reply(204);
  if (!env.EVENTS_STORE) return reply(503);
  const body = await request.text();
  if (body.length > 1000) return reply(413);
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return reply(400);
  }
  if (!["website", "calendar", "search_empty"].includes(data.action))
    return reply(422);
  const id =
    typeof data.eventId === "string" &&
    /^(xl-\d+|unverified-\d+|legacy-[a-f0-9]+)$/.test(data.eventId)
      ? data.eventId
      : "";
  if (data.action !== "search_empty" && !id) return reply(422);
  let query =
    data.action === "search_empty" && typeof data.query === "string"
      ? data.query.normalize("NFKC").trim().slice(0, 120)
      : "";
  // Do not store emails, phone numbers, URLs or other identifiers from free text.
  if (/@|https?:|\d[\d\s()+-]{6,}/i.test(query)) query = "[redacted]";
  const at = new Date().toISOString(),
    entry = { action: data.action as string, eventId: id, query, at };
  // One immutable record per action avoids read/modify/write counter races.
  // A random action key is not stored in the browser or reused across visits.
  await env.EVENTS_STORE.put(
    "metric:" + at.slice(0, 10) + ":" + data.action + ":" + crypto.randomUUID(),
    JSON.stringify(entry),
    { expirationTtl: 30 * 86400, metadata: entry },
  );
  return reply(204);
}
