"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDownload,
  EventPracticalDetails,
} from "./EventPracticalDetails";
import { EventCorrection } from "./EventCorrection";
import {
  calendarLink,
  dateLabel,
  eventPath,
  eventCount,
  metricNames,
  rankingMetrics,
  reach,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
import { slugify } from "@/lib/event-pages";
import { trackEventAction } from "@/lib/events-tracking";
export function EventDetailPage({
  event,
  asOf,
}: {
  event: DirectoryEvent;
  asOf: string;
}) {
  const [correction, setCorrection] = useState(false),
    [copied, setCopied] = useState(""),
    [today, setToday] = useState(asOf);
  useEffect(() => setToday(todayISO()), []);
  const r = reach(event),
    ended = event.end && event.end < today;
  return (
    <article className="ev-event-page">
      <nav className="ev-breadcrumb" aria-label="Breadcrumb">
        <Link href="/events">Events</Link>
        <span>/</span>
        {event.city && event.precision === "city" && (
          <Link href={"/events/" + slugify(event.city)}>{event.city}</Link>
        )}
        {event.start && (
          <>
            <span>/</span>
            <Link href={"/events/" + event.start.slice(0, 7)}>
              {event.start.slice(0, 7)}
            </Link>
          </>
        )}
      </nav>
      <h1>{event.name}</h1>
      <p className="ev-detail-location">
        {[event.city, event.countryCode ? event.country : ""]
          .filter(Boolean)
          .join(", ") || "Location TBA"}{" "}
        · {event.format}
      </p>
      <div className="ev-detail-topics">
        {event.topics.map((t) => (
          <Link
            className="ev-category"
            key={t}
            href={"/events/" + t.toLowerCase()}
          >
            {t}
          </Link>
        ))}
      </div>
      <div className="ev-detail-dates">
        <div>
          <b>{dateLabel(event)}</b>
          <span className="ev-date-state">
            {ended
              ? "This edition has ended"
              : event.dateStatus === "confirmed"
                ? "Confirmed dates"
                : !event.start
                  ? "Dates TBA"
                  : event.dateStatus === "unverified"
                    ? "Dates need confirmation"
                    : "Provisional dates"}
          </span>
        </div>
        {calendarLink(event) && (
          <a
            href={calendarLink(event)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEventAction("calendar", event.id)}
          >
            Add to calendar
          </a>
        )}
        {event.start && <CalendarDownload event={event} />}
      </div>
      <p className="ev-description">{event.description}</p>
      <EventPracticalDetails
        event={event}
        onCorrect={() => setCorrection(true)}
      />
      <section className="ev-evidence">
        <h2>Audience signals</h2>
        <p>
          {r.score === null
            ? "Insufficient data for a comparable reach index."
            : `Reach index ${r.score}/100 · ${r.signals}/4 recorded signals.`}
        </p>
        {rankingMetrics(event).map((m) => (
          <div className="ev-metric" key={m.type}>
            <div>
              <strong>{new Intl.NumberFormat("en-GB").format(m.value)}</strong>
              <span>{metricNames[m.type]}</span>
            </div>
            <div>
              <a href={m.source} target="_blank" rel="noopener noreferrer">
                Source
              </a>
              <small>
                {m.edition ? "Edition " + m.edition + " · " : ""}Checked{" "}
                {m.asOf}
              </small>
            </div>
          </div>
        ))}
        {event.sharedSeriesWith && (
          <p className="ev-footnote">
            Shared series audience is counted once across its editions.
          </p>
        )}
      </section>
      <details className="ev-source-details">
        <summary>Dates, location & sources</summary>
        <p>{event.dateNote}</p>
        <p>
          Event details updated {event.updatedAt || event.verifiedAt}. Confirm
          current booking conditions with the organiser.
        </p>
        <p>
          {event.precision === "city"
            ? "Discovery-map pins show the city centre. Use the venue map for the address."
            : event.precision === "country"
              ? "Only the country is established; the map pin is an approximate reference."
              : "An exact location is not yet established."}
        </p>
        {event.website && (
          <a href={event.website} target="_blank" rel="noopener noreferrer">
            Official event website
          </a>
        )}
      </details>
      <div className="ev-detail-actions">
        {event.website && (
          <a
            className="ev-primary"
            href={event.website}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEventAction("website", event.id)}
          >
            Visit official website
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(location.origin + eventPath(event))
              .then(() => setCopied("Link copied"))
              .catch(() => setCopied("Copy the URL from your address bar."));
          }}
        >
          Share event
        </button>
        <span role="status">{copied}</span>
      </div>
      <aside className="ev-organiser">
        <h2>Are you the organiser?</h2>
        <button type="button" onClick={() => setCorrection(true)}>
          Update your event
        </button>
        <Link href="/#business-areas">Explore studio services</Link>
      </aside>
      <p className="ev-calendar-help">
        Download .ics to use a calendar app without a Google account. Times are
        only included when published; otherwise the file uses an all-day
        placeholder.
      </p>
      <EventCorrection
        open={correction}
        onClose={() => setCorrection(false)}
        event={event}
        events={[event]}
      />
    </article>
  );
}
