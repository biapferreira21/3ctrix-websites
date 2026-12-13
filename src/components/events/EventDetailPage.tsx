"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Sparkles,
  ArrowRight,
  AlignLeft,
} from "lucide-react";
import { EventPracticalDetails, EventProgramme } from "./EventPracticalDetails";
import { EventLogo, EventPickOffer } from "./EventPicks";
import { EventRatings } from "./EventRatings";
import { EventShare } from "./EventShare";
import { SaveEventButton } from "./EventPlans";
import {
  eventPath,
  metricNames,
  rankingMetrics,
  reach,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
import { eventDetailPresentation } from "@/lib/event-detail";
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
  const indexDetails = useRef<HTMLDetailsElement>(null);
  useEffect(() => setToday(todayISO()), []);
  const r = reach({ ...event, rating: rating || undefined });
  const booking = eventDetailPresentation(event, today);
  const description = event.description
    .replace(/(?:[^.]*focused on[^.]*\.\s*)?Takes place in[^.]*\.?$/i, "")
    .trim();
  const influence = communityIndex(
    reach({ ...event, rating: undefined }).score,
    rating || undefined,
  ).influence;
  return (
    <article className="ev-event-page ev-event-clean ev-event-refresh">
      <nav className="ev-breadcrumb" aria-label="Breadcrumb">
        <Link href="/events">
          <ArrowLeft size={14} aria-hidden />
          All events
        </Link>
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
              {new Intl.DateTimeFormat("en-GB", {
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(event.start + "T12:00:00Z"))}
            </Link>
          </>
        )}
      </nav>
      <header className="ev-event-hero">
        <div className="ev-event-eyebrow">
          <div className="ev-event-identity">
            <EventLogo event={event} size={44} />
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
              {event.format !== "To be confirmed" && (
                <span className="ev-event-format">{event.format}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="ev-event-score"
            aria-label={`Event index ${r.score} out of 100. How the index works`}
            aria-controls="event-index-info"
            onClick={() => {
              if (!indexDetails.current) return;
              indexDetails.current.open = true;
              indexDetails.current
                .querySelector("summary")
                ?.focus({ preventScroll: true });
              indexDetails.current.scrollIntoView({
                block: "center",
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              });
            }}
          >
            <Sparkles size={14} aria-hidden />
            <strong>
              {r.score}
              <small>/100</small>
            </strong>
            <span>Index</span>
          </button>
        </div>
        <h1 className={event.name.length > 85 ? "ev-long-title" : undefined}>
          {event.name}
        </h1>
        <svg
          className="ev-event-hero-art"
          viewBox="0 0 220 145"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 98C37 101 45 21 91 23S142 143 202 103"
            stroke="#9DAE95"
            strokeWidth="1.2"
          />
          <ellipse
            cx="121"
            cy="75"
            rx="80"
            ry="34"
            transform="rotate(-28 121 75)"
            stroke="#AB91C4"
            strokeWidth="1.2"
          />
          <g className="ev-orbit-main">
            <circle cx="111" cy="72" r="34" fill="#E6DCF4" stroke="#B7A0CF" />
            <path d="M81 86C92 98 118 105 141 81" stroke="#B7A0CF" />
          </g>
          <g className="ev-orbit-small">
            <rect
              x="165"
              y="24"
              width="29"
              height="29"
              rx="9"
              transform="rotate(12 165 24)"
              fill="#F2E3B8"
              stroke="#CDB780"
            />
          </g>
          <circle cx="39" cy="100" r="9" fill="#DCE9D6" stroke="#9DAE95" />
          <path
            d="M197 111V121M192 116H202"
            stroke="#75518E"
            strokeWidth="1.2"
          />
          <circle cx="62" cy="31" r="2.5" fill="#CDB780" />
        </svg>
      </header>
      <EventPracticalDetails event={event} today={today} />
      <div className="ev-detail-actions">
        {booking.primaryHref && (
          <a
            className="ev-primary"
            href={booking.primaryHref}
            target="_blank"
            rel={
              booking.sponsored
                ? "sponsored noopener noreferrer"
                : "noopener noreferrer"
            }
            onClick={() => trackEventAction("website", event.id)}
          >
            {booking.primaryLabel} <ArrowUpRight size={16} aria-hidden />
          </a>
        )}
        <SaveEventButton eventId={event.id} />
        <EventShare
          url={"https://3ctrix.com" + eventPath(event)}
          title={event.name}
          label="Share"
          text={"Shall we explore " + event.name + " together?"}
        />
      </div>
      <EventPickOffer event={event} />
      <div
        className={
          "ev-event-story" +
          (!description && !event.postURL ? " ev-no-description" : "")
        }
      >
        {(description || event.postURL) && (
          <section className="ev-event-about" aria-labelledby="ev-about-title">
            <h2 id="ev-about-title">
              <AlignLeft size={18} aria-hidden />
              About the event
            </h2>
            {description && <p className="ev-description">{description}</p>}
            <div className="ev-event-reading-links">
              {booking.primaryLabel !== "Official website" && event.website && (
                <a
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
                  Read our post <ArrowRight size={14} aria-hidden />
                </a>
              )}
            </div>
          </section>
        )}
        <EventProgramme event={event} />
      </div>
      <EventRatings event={event} onSummary={setRating} />
      <div className="ev-event-footnotes">
        <details
          className="ev-source-details ev-index-details"
          id="event-index-info"
          ref={indexDetails}
        >
          <summary>How the index works</summary>
          <p>
            Recorded reach and community experience, on a 0–100 scale. Recent,
            more complete ratings gain influence as more people contribute. A
            few reviews have a small effect.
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
      </div>
    </article>
  );
}
