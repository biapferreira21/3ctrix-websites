"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  CalendarDownload,
  EventPracticalDetails,
} from "./EventPracticalDetails";
import { EventPickOffer } from "./EventPicks";
import { EventRatings } from "./EventRatings";
import { EventShare } from "./EventShare";
import { SaveEventButton } from "./EventPlans";
import {
  calendarLink,
  dateLabel,
  eventPath,
  metricNames,
  rankingMetrics,
  reach,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
import { communityIndex, type RatingSummary } from "@/lib/event-ratings";
import { slugify } from "@/lib/event-pages";
import { trackEventAction } from "@/lib/events-tracking";
export function EventDetailPage({
  event,
  asOf,
}: {
  event: DirectoryEvent;
  asOf: string;
}) {
  const [today, setToday] = useState(asOf);
  const [rating, setRating] = useState<RatingSummary | null>(null);
  useEffect(() => setToday(todayISO()), []);
  const r = reach({ ...event, rating: rating || undefined });
  const ended = event.end && event.end < today;
  const description = event.description
    .replace(/(?:[^.]*focused on[^.]*\.\s*)?Takes place in[^.]*\.?$/i, "")
    .trim();
  const influence = communityIndex(
    reach({ ...event, rating: undefined }).score,
    rating || undefined,
  ).influence;
  return (
    <article className="ev-event-page ev-event-clean">
      <nav className="ev-breadcrumb" aria-label="Breadcrumb">
        <Link href="/events">Events</Link>
        {event.city && event.precision === "city" && (
          <>
            <span>/</span>
            <Link href={"/events/" + slugify(event.city)}>{event.city}</Link>
          </>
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
      <div className="ev-event-title">
        <div>
          <h1>{event.name}</h1>
          <p className="ev-detail-location">
            {[event.city, event.countryCode ? event.country : ""]
              .filter(Boolean)
              .join(", ") || "Location TBA"}{" "}
            · {event.format}
          </p>
        </div>
        <div
          className="ev-event-index"
          aria-label={"Event index " + r.score + " out of 100"}
        >
          <Sparkles size={16} />
          <strong>
            {r.score}
            <small>/100</small>
          </strong>
          <span>Index</span>
        </div>
      </div>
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
              ? "Edition ended"
              : event.dateStatus === "confirmed"
                ? "Confirmed"
                : !event.start
                  ? "Dates TBA"
                  : event.dateStatus === "unverified"
                    ? "Needs confirmation"
                    : "Provisional"}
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
      {description && <p className="ev-description">{description}</p>}
      <div className="ev-detail-actions">
        {event.website && (
          <a
            className="ev-primary"
            href={event.website}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEventAction("website", event.id)}
          >
            Official website <ArrowUpRight size={14} aria-hidden />
          </a>
        )}
        {event.postURL && (
          <a href={event.postURL}>
            Read our post <ArrowUpRight size={14} />
          </a>
        )}
        <SaveEventButton eventId={event.id} />
        <EventShare
          url={"https://3ctrix.com" + eventPath(event)}
          title={event.name}
          label="Share event"
          text={"Shall we explore " + event.name + " together?"}
        />
      </div>
      <EventPickOffer event={event} />
      <EventPracticalDetails event={event} />
      <EventRatings event={event} onSummary={setRating} />
      <details className="ev-source-details ev-index-details">
        <summary>How the index works</summary>
        <p>
          Recorded reach and community experience, on a 0–100 scale. Recent,
          more complete ratings gain influence as more people contribute. A few
          reviews have a small effect.
        </p>
        {rating && (
          <p>
            Community weight: {Math.round(influence * 100)}%. Ratings reflect
            past experiences; future editions may differ.
          </p>
        )}
        <p>
          Without ratings, the recorded reach index applies. A zero means no
          comparable data.
        </p>
      </details>
      <details className="ev-source-details">
        <summary>Sources & event facts</summary>
        {event.dateStatus !== "confirmed" && event.dateNote && (
          <p>{event.dateNote}</p>
        )}
        <p>
          Updated {event.updatedAt || event.verifiedAt}.{" "}
          {event.precision === "city"
            ? "Discovery map: city centre."
            : event.precision === "country"
              ? "Discovery map: approximate country location."
              : "Location TBA."}
        </p>
        {rankingMetrics(event)
          .filter((m) => m.type !== "linkedin")
          .map((m) => (
            <div className="ev-compact-fact" key={m.type}>
              <span>{metricNames[m.type]}</span>
              <b>{new Intl.NumberFormat("en-GB").format(m.value)}</b>
              <a href={m.source} target="_blank" rel="noopener noreferrer">
                Source <ArrowUpRight size={13} aria-hidden />
              </a>
              <small>
                {m.edition ? m.edition + " edition · " : ""}
                {m.asOf}
              </small>
            </div>
          ))}
        {event.detailsSources?.map((s, i) => (
          <a
            className="ev-fact-source"
            href={s.url}
            key={i}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official details · {s.asOf} <ArrowUpRight size={13} aria-hidden />
          </a>
        ))}
        {event.website && (
          <a
            className="ev-fact-source"
            href={event.website}
            target="_blank"
            rel="noopener noreferrer"
          >
            Event website <ArrowUpRight size={13} aria-hidden />
          </a>
        )}
      </details>
    </article>
  );
}
