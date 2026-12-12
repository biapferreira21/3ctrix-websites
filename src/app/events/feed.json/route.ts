import { readEventSnapshot } from "@/lib/event-catalogue.server";
import { eventFeed } from "@/lib/event-discovery";
export const dynamic = "force-dynamic";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "X-Robots-Tag": "noindex",
  Link: '<https://3ctrix.com/events/openapi.json>; rel=service-desc; type="application/vnd.oai.openapi+json", <https://3ctrix.com/events>; rel=canonical',
};
export async function GET(request: Request) {
  try {
    const snapshot = await readEventSnapshot();
    let body;
    try {
      body = eventFeed(
        snapshot.events,
        new URL(request.url).searchParams,
        snapshot.metadata.updatedAt,
      );
    } catch (e) {
      return Response.json(
        { error: (e as Error).message },
        { status: 400, headers: { ...headers, "Cache-Control": "no-store" } },
      );
    }
    return Response.json(body, {
      headers: {
        ...headers,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
      },
    });
  } catch {
    return Response.json(
      { error: "The event feed is temporarily unavailable." },
      {
        status: 503,
        headers: {
          ...headers,
          "Retry-After": "60",
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    },
  });
}
