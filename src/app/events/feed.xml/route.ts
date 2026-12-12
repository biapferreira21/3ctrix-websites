import { readEventSnapshot } from "@/lib/event-catalogue.server";
import { dateLabel, eventPath, todayISO } from "@/lib/events";
import { DISCOVERY_SITE } from "@/lib/event-discovery";
export const dynamic = "force-dynamic";
const xml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
export async function GET() {
  try {
    const { events, metadata } = await readEventSnapshot(),
      today = todayISO();
    const items = events
      .filter((e) => !e.start || (e.end || e.start) >= today)
      .sort(
        (a, b) =>
          (b.updatedAt || b.verifiedAt || metadata.snapshotAt).localeCompare(
            a.updatedAt || a.verifiedAt || metadata.snapshotAt,
          ) || a.name.localeCompare(b.name),
      )
      .slice(0, 100);
    const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>3C Trix Events Atlas</title><link>${DISCOVERY_SITE}/events</link><description>Recently updated technology events, with recorded dates and official links. Check current details with the organiser.</description><language>en</language><lastBuildDate>${new Date(metadata.updatedAt + "T00:00:00Z").toUTCString()}</lastBuildDate><atom:link href="${DISCOVERY_SITE}/events/feed.xml" rel="self" type="application/rss+xml"/>${items
      .map((e) => {
        const url = DISCOVERY_SITE + eventPath(e);
        return `<item><title>${xml(e.name)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid><pubDate>${new Date((e.updatedAt || e.verifiedAt || metadata.snapshotAt) + "T00:00:00Z").toUTCString()}</pubDate><description>${xml(`${dateLabel(e)} · ${e.city}, ${e.country}. ${e.dateStatus} dates. ${e.description}`)}</description>${e.topics.map((t) => `<category>${xml(t)}</category>`).join("")}</item>`;
      })
      .join("")}</channel></rss>`;
    return new Response(body, {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    return new Response("Feed temporarily unavailable.", {
      status: 503,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
}
