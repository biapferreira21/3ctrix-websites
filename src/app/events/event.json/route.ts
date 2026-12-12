import { readEventSnapshot } from "@/lib/event-catalogue.server";
import { publicEventRecord } from "@/lib/event-discovery";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("event") || "";
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "X-Robots-Tag": "noindex",
    "Cache-Control": "public, max-age=60",
  };
  if (!/^[a-z0-9][a-z0-9-]{0,199}$/i.test(id))
    return Response.json(
      { error: "Supply an event ID or slug." },
      { status: 400, headers },
    );
  try {
    const { events } = await readEventSnapshot();
    const event = events.find(
      (e) => e.id === id || e.slug === id || e.aliasIds?.includes(id),
    );
    if (!event)
      return Response.json(
        { error: "Event not found." },
        { status: 404, headers },
      );
    return Response.json(publicEventRecord(event), { headers });
  } catch {
    return Response.json(
      { error: "Event details are temporarily unavailable." },
      {
        status: 503,
        headers: {
          ...headers,
          "Cache-Control": "no-store",
          "Retry-After": "60",
        },
      },
    );
  }
}
