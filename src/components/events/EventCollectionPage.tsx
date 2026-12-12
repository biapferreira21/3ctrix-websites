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
import { discoveryGuides, guideExplorerURL, type EventCollection, type EventSummary } from "@/lib/event-pages";
import { EventShare } from "./EventShare";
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
  const guide = discoveryGuides.find((g) => "/events/" + g.slug === path);
  const items = events
    .filter((e) => !e.start || (e.end || e.start) >= asOf)
    .sort((a, b) =>
      collection.type === "month" || collection.type === "guide"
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
      <p>{guide?.note || collection.description}</p>
      <p className="ev-collection-count">
        {eventCount(items.length)} · Upcoming, ongoing and dates TBA
      </p>
      {guide && (
        <div className="ev-guide-intro">
          <div className="ev-detail-actions">
            <Link href={guideExplorerURL(guide)} className="ev-primary">Explore map & filters</Link>
            <EventShare url={DISCOVERY_SITE + path} title={guide.title} text="Find an event. Make a plan together." label="Share this shortlist" />
          </div>
          <p className="ev-date-state">Next dates first · Undated events last</p>
        </div>
      )}
      <div className="ev-landing-list">
        {shown.map((e) => (
          <Link prefetch={false} key={e.id} href={eventPath(e)}>
            <strong>{e.name}</strong>
            <span>
              {[e.city, e.countryCode ? e.country : ""]
                .filter(Boolean)
                .join(", ") || "Location TBA"}
            </span>
            <span>
              {dateLabel(e)}
              {guide && e.start && e.dateStatus !== "confirmed" &&
                (e.dateStatus === "provisional" ? " · Provisional" : " · Needs confirmation")}
            </span>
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
      {(guide || path === "/events/ai") && (
        <nav className="ev-browse-links ev-guide-related" aria-label="More event shortlists">
          {discoveryGuides.filter((g) => g.slug !== guide?.slug).map((g) => <Link key={g.slug} href={"/events/" + g.slug}>{g.title}</Link>)}
          <Link href="/events/browse">Browse all destinations & topics</Link>
        </nav>
      )}
    </>
  );
}
