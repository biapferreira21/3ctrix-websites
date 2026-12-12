import Link from "next/link";
import {
  eventCount,
  eventPath,
  dateLabel,
  reach,
  compareEventIndex,
} from "@/lib/events";
import {
  eventListSchema,
  discoveryPageURL,
  DISCOVERY_SITE,
} from "@/lib/event-discovery";
import type { EventCollection, EventSummary } from "@/lib/event-pages";
export function EventCollectionPage({
  collection,
  events,
  asOf,
  page = 0,
  path,
}: {
  collection: Pick<EventCollection, "type" | "title" | "description">;
  events: EventSummary[];
  asOf: string;
  page?: number;
  path: string;
}) {
  const items = events
    .filter((e) => !e.start || (e.end || e.start) >= asOf)
    .sort((a, b) =>
      collection.type === "month"
        ? (a.start || "9999").localeCompare(b.start || "9999") ||
          a.name.localeCompare(b.name)
        : compareEventIndex(a, b, asOf),
    );
  const shown = items.slice(page * 30, (page + 1) * 30),
    url = DISCOVERY_SITE + discoveryPageURL(path, page),
    schema = eventListSchema(shown, url, collection.title, page * 30);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
        }}
      />
      <nav className="ev-breadcrumb" aria-label="Breadcrumb">
        <Link href="/events">All events</Link>
        <span>/</span>
        <Link href="/events/browse">Browse</Link>
        <span>/</span>
        <span>{collection.title}</span>
      </nav>
      <h1>{collection.title}</h1>
      <p>{collection.description}</p>
      <p className="ev-collection-count">
        {eventCount(items.length)} · Upcoming, ongoing and dates TBA
      </p>
      <div className="ev-landing-list">
        {shown.map((e) => (
          <Link prefetch={false} key={e.id} href={eventPath(e)}>
            <strong>{e.name}</strong>
            <span>
              {[e.city, e.countryCode ? e.country : ""]
                .filter(Boolean)
                .join(", ") || "Location TBA"}
            </span>
            <span>{dateLabel(e)}</span>
            <small>
              {e.topics.join(" · ")} · Index {reach(e).score}/100
            </small>
          </Link>
        ))}
      </div>
      {!items.length && (
        <p>
          No upcoming events are currently listed here.{" "}
          <Link href="/events">Explore all events</Link>.
        </p>
      )}
      <nav className="ev-pagination" aria-label="Collection pages">
        <span>
          {items.length ? page * 30 + 1 : 0}–
          {Math.min((page + 1) * 30, items.length)} of{" "}
          {items.length.toLocaleString("en-GB")}
        </span>
        {page > 0 && (
          <Link href={discoveryPageURL(path, page - 1)} rel="prev">
            Previous page
          </Link>
        )}
        {(page + 1) * 30 < items.length && (
          <Link href={discoveryPageURL(path, page + 1)} rel="next">
            Next page
          </Link>
        )}
      </nav>
    </>
  );
}
