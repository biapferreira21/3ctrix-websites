import { ImageResponse } from "next/og";
import { readEventCatalogue } from "@/lib/event-catalogue.server";
import { dateLabel } from "@/lib/events";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = (await readEventCatalogue()).find((e) => e.slug === slug);
  if (!event) return new Response("Event not found", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#f7f6f0",
          color: "#173c2c",
          padding: 70,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -60,
            top: -90,
            width: 390,
            height: 390,
            borderRadius: "50%",
            background: "#e7ddf5",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 100,
            bottom: -150,
            width: 330,
            height: 330,
            borderRadius: "50%",
            background: "#ead7a1",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 4 }}>
          3C TRIX / EVENTS
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              display: "flex",
              fontSize: event.name.length > 70 ? 46 : 62,
              fontWeight: 700,
              lineHeight: 1.15,
              maxWidth: 1020,
            }}
          >
            {event.name.slice(0, 160)}
          </div>
          <div style={{ display: "flex", fontSize: 28 }}>
            {[event.city, event.country]
              .filter((s) => s && s !== "TBA")
              .join(", ") || "Location to be announced"}
          </div>
          <div style={{ display: "flex", fontSize: 26 }}>
            {dateLabel(event)}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24 }}>
          {event.topics.join(" · ")} / 3ctrix.com/events
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=60" },
    },
  );
}
