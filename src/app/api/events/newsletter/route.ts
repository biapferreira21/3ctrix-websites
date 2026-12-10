import { getCloudflareContext } from "@opennextjs/cloudflare";
import { alertRequest, type AlertEnv } from "@/lib/event-alerts";
export async function POST(request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return Response.json(
      { ok: false, error: "Please use the newsletter form on this website." },
      { status: 403 },
    );
  const raw = await request.text();
  if (raw.length > 4000)
    return Response.json(
      { ok: false, error: "Request is too large." },
      { status: 413 },
    );
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return Response.json(
      { ok: false, error: "Invalid request." },
      { status: 400 },
    );
  }
  try {
    const headers = new Headers(request.headers);
    headers.delete("Content-Length");
    const forwarded = new Request(request.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...data, eventId: "__newsletter" }),
    });
    return await alertRequest(
      forwarded,
      getCloudflareContext().env as unknown as AlertEnv,
    );
  } catch {
    return Response.json(
      {
        ok: false,
        error:
          "Newsletter sign-up is temporarily unavailable. Please try again.",
      },
      { status: 503 },
    );
  }
}
