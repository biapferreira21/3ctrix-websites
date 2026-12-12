import Link from "next/link";
import { ArrowUpRight, MapPin, ChevronLeft, ChevronRight } from "lucide-react";
import {
  dateLabel,
  eventCount,
  eventPath,
  reach,
  type DirectoryEvent,
} from "@/lib/events";
import { discoveryPageURL, DISCOVERY_PAGE_SIZE } from "@/lib/event-discovery";
import { EventLogo } from "./EventPicks";
export function EventDiscoveryResults({
  events,
  total,
  page,
  params,
}: {
  events: DirectoryEvent[];
  total: number;
  page: number;
  params: URLSearchParams;
}) {
  return (
    <>
      <div className="ev-results-heading">
        <h2>The events leaderboard</h2>
        <span>{eventCount(total)}</span>
      </div>
      <div className="ev-table" role="region" aria-label="Event ranking">
        <div className="ev-table-head">
          <span>#</span>
          <span>Event</span>
          <span>Field</span>
          <span>Next edition</span>
          <span>Data coverage</span>
          <span>Event index</span>
          <span />
        </div>
        {events.map((e, i) => (
          <Link
            prefetch={false}
            key={e.id}
            href={eventPath(e)}
            className="ev-row"
          >
            <span className="ev-rank">
              {String(page * DISCOVERY_PAGE_SIZE + i + 1).padStart(2, "0")}
            </span>
            <span
              className={
                e.logoURL ? "ev-event-cell ev-has-logo" : "ev-event-cell"
              }
            >
              <EventLogo event={{ logoURL: e.logoURL }} />
              <span>
                <strong>{e.name}</strong>
                <small>
                  <MapPin size={11} />
                  {[e.city, e.countryCode ? e.country : ""]
                    .filter(Boolean)
                    .join(", ") || "Location TBA"}
                </small>
              </span>
            </span>
            <span className="ev-table-category">{e.category}</span>
            <span className="ev-table-date">
              {dateLabel(e)}
              <span className="ev-date-state">
                {e.dateStatus === "confirmed"
                  ? "Confirmed dates"
                  : e.start
                    ? "Dates need confirmation"
                    : "To be announced"}
              </span>
            </span>
            <span className="ev-table-audience">
              <span className="ev-unmeasured">
                <b>{reach(e).signals}/4</b>
                <small>Recorded signals</small>
              </span>
            </span>
            <span className="ev-reach">
              <b>{reach(e).score}</b>
              <span className="ev-reach-track">
                <i style={{ width: reach(e).score + "%" }} />
              </span>
              <small>
                {e.rating?.count
                  ? `${e.rating.count} ${e.rating.count === 1 ? "rating" : "ratings"}`
                  : reach(e).signals
                    ? "Recorded data"
                    : "No data"}
              </small>
            </span>
            <ArrowUpRight size={15} />
          </Link>
        ))}
      </div>
      {!events.length && (
        <p>
          No events match these filters.{" "}
          <Link href="/events">Explore all events</Link>.
        </p>
      )}
      <nav className="ev-pagination" aria-label="Event pages">
        <span>
          {total ? page * 30 + 1 : 0}–{Math.min((page + 1) * 30, total)} of{" "}
          {total.toLocaleString("en-GB")}
        </span>
        {page > 0 && (
          <Link
            aria-label="Previous page"
            href={discoveryPageURL("/events", page - 1, params)}
          >
            <ChevronLeft size={17} />
          </Link>
        )}
        {(page + 1) * 30 < total && (
          <Link
            aria-label="Next page"
            href={discoveryPageURL("/events", page + 1, params)}
          >
            <ChevronRight size={17} />
          </Link>
        )}
      </nav>
    </>
  );
}
