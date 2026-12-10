export type EventMetricsEnv = {
  EVENT_METRICS?: {
    writeDataPoint(data: {
      indexes: string[];
      blobs: string[];
      doubles: number[];
    }): void;
  };
};
export async function metricRequest(request: Request, env: EventMetricsEnv) {
  const reply = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return reply(403);
  if (request.headers.get("DNT") === "1") return reply(204);
  if (!env.EVENT_METRICS) return reply(503);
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
    /^(xl-\d+|legacy-[a-f0-9]+)$/.test(data.eventId)
      ? data.eventId
      : "";
  if (data.action !== "search_empty" && !id) return reply(422);
  let query =
    data.action === "search_empty" && typeof data.query === "string"
      ? data.query.normalize("NFKC").trim().slice(0, 120)
      : "";
  // Do not store emails, phone numbers, URLs or other identifiers from free text.
  if (/@|https?:|\d[\d\s()+-]{6,}/i.test(query)) query = "[redacted]";
  env.EVENT_METRICS.writeDataPoint({
    indexes: ["events"],
    blobs: [data.action, id, query],
    doubles: [1],
  });
  return reply(204);
}
