"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  eventCount,
  eventPath,
  dateLabel,
  todayISO,
  reach,
  compareEventIndex,
} from "@/lib/events";
import { useEventRatings } from "./useEventRatings";
import { withEventRatings } from "@/lib/event-ratings";
import type { EventCollection, EventSummary } from "@/lib/event-pages";
export function EventCollectionPage({
  collection,
  events,
  asOf,
}: {
  collection: Pick<EventCollection, "type" | "title" | "description">;
  events: EventSummary[];
  asOf: string;
}) {
  const [today, setToday] = useState(asOf),
    [limit, setLimit] = useState(30);
  useEffect(() => setToday(todayISO()), []);
  const summaries = useEventRatings();
  const items = withEventRatings(events, summaries)
    .filter((e) => !e.start || (e.end || e.start) >= today)
    .sort((a, b) =>
      collection.type === "month"
        ? (a.start || "9999").localeCompare(b.start || "9999") ||
          a.name.localeCompare(b.name)
        : compareEventIndex(a, b, today),
    );

  return (
    <>
      <nav className="ev-breadcrumb" aria-label="Breadcrumb">
        <Link href="/events">All events</Link>
        <span>/</span>
        <span>{collection.title}</span>
      </nav>
      <h1>{collection.title}</h1>
      <p>{collection.description}</p>
      <p className="ev-collection-count">
        {eventCount(items.length)} · Upcoming, ongoing and dates TBA
      </p>
      <div className="ev-landing-list">
        {items.slice(0, limit).map((e) => (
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
      {items.length > limit && (
        <button
          className="ev-primary"
          type="button"
          onClick={() => setLimit((n) => n + 30)}
        >
          Show more events
        </button>
      )}
    </>
  );
}
