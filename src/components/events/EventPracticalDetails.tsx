"use client";
import { trackEventAction } from "@/lib/events-tracking";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Download,
  CalendarDays,
  CalendarPlus,
  MapPin,
  Ticket,
  Clock3,
  Mic2,
  ArrowRight,
  Info,
} from "lucide-react";
import {
  makeEventICS,
  safeURL,
  todayISO,
  dateLabel,
  calendarLink,
  type DirectoryEvent,
} from "@/lib/events";
import {
  eventDetailPresentation,
  eventStartTime,
  eventDateSummary,
} from "@/lib/event-detail";
function LinkOut({
  href,
  children,
}: {
  href?: string;
  children: React.ReactNode;
}) {
  return href && safeURL(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={13} />
    </a>
  ) : null;
}
export function CalendarDownload({ event }: { event: DirectoryEvent }) {
  return (
    <button
      type="button"
      className="ev-ics"
      title="Use the .ics file in any calendar app, without a Google account"
      onClick={() => {
        trackEventAction("calendar", event.id);
        const text = makeEventICS(event);
        if (!text) return;
        const url = URL.createObjectURL(
            new Blob([text], { type: "text/calendar;charset=utf-8" }),
          ),
          a = document.createElement("a");
        a.href = url;
        a.download =
          event.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 100) + ".ics";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      <Download size={13} />
      Download .ics
    </button>
  );
}
export function EventPracticalDetails({
  event,
  today = todayISO(),
}: {
  event: DirectoryEvent;
  today?: string;
}) {
  const d = event.details;
  const { price, priceLabel, state, ended, location, venue, address, map } =
    eventDetailPresentation(event, today);
  const { time, zone } = eventStartTime(event);
  const calendar = calendarLink(event);
  return (
    <section className="ev-event-facts" aria-label="Event at a glance">
      <div className="ev-facts-grid">
        <section
          className="ev-fact-card ev-fact-when"
          aria-labelledby="ev-when-title"
        >
          <h2 id="ev-when-title">
            <CalendarDays size={18} aria-hidden />
            When
          </h2>
          <strong className="ev-fact-value">{eventDateSummary(event)}</strong>
          <span
            className={
              "ev-edition-state " +
              (ended
                ? "past"
                : !event.start || event.dateStatus !== "confirmed"
                  ? "pending"
                  : "confirmed")
            }
          >
            <i aria-hidden />
            {state}
          </span>
          {event.start && (
            <span className="ev-fact-time">
              <Clock3 size={14} aria-hidden />
              {time}
              {zone && <small>{zone}</small>}
            </span>
          )}
          {calendar && (
            <details className="ev-calendar-options">
              <summary>
                <CalendarPlus size={15} aria-hidden />
                Add to calendar
              </summary>
              <div>
                <a
                  href={calendar}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEventAction("calendar", event.id)}
                >
                  Google Calendar <ArrowUpRight size={14} aria-hidden />
                </a>
                <CalendarDownload event={event} />
              </div>
            </details>
          )}
        </section>
        <section
          className="ev-fact-card ev-fact-where"
          aria-labelledby="ev-where-title"
        >
          <h2 id="ev-where-title">
            <MapPin size={18} aria-hidden />
            Where
          </h2>
          <strong className="ev-fact-value">{location}</strong>
          <p>
            {venue ||
              (event.format === "Online" ? "Attend online" : "Venue TBA")}
          </p>
          {address && <small>{address}</small>}
          <LinkOut href={map}>View map</LinkOut>
        </section>
        <section
          className="ev-fact-card ev-fact-tickets"
          aria-labelledby="ev-tickets-title"
        >
          <h2 id="ev-tickets-title">
            <Ticket size={18} aria-hidden />
            Tickets
          </h2>
          <strong className="ev-fact-value">{priceLabel}</strong>
          {price && (
            <>
              <p>{price.label}</p>
              <small>{price.tax}</small>
            </>
          )}
          {price?.validUntil && (
            <small className="ev-price-deadline">
              Until{" "}
              {dateLabel({ start: price.validUntil, end: price.validUntil })}
            </small>
          )}
          {(price || d?.ticketTypes?.length) && (
            <details className="ev-ticket-details">
              <summary>Pass details</summary>
              {d?.ticketTypes?.length ? (
                <p>{d.ticketTypes.join(" · ")}</p>
              ) : null}
              {price && <small>Price checked {price.asOf}</small>}
            </details>
          )}
        </section>
      </div>
      {d?.qualification && (
        <p className="ev-event-note">
          <Info size={15} aria-hidden />
          {d.qualification}
        </p>
      )}
      {!event.start && <DateAlert event={event} />}
    </section>
  );
}
export function EventProgramme({ event }: { event: DirectoryEvent }) {
  const d = event.details;
  return (
    <section
      className="ev-event-programme"
      aria-labelledby="ev-programme-title"
    >
      <h2 id="ev-programme-title">
        <Mic2 size={18} aria-hidden />
        Programme
      </h2>
      <div className="ev-programme-links">
        <LinkOut href={d?.agendaURL}>View agenda</LinkOut>
        <LinkOut href={d?.speakersURL}>Speaker page</LinkOut>
      </div>
      {d?.speakers?.length ? (
        <details className="ev-speaker-list">
          <summary>
            {d.speakers.length}{" "}
            {d.speakers.length === 1 ? "speaker" : "speakers"}
            <ArrowRight size={16} aria-hidden />
          </summary>
          <ul tabIndex={0} aria-label="Published speaker list">
            {d.speakers.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </details>
      ) : !d?.agendaURL && !d?.speakersURL ? (
        <p className="ev-programme-empty">Programme to be announced.</p>
      ) : null}
    </section>
  );
}
function DateAlert({ event }: { event: DirectoryEvent }) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false);
  return (
    <div className="ev-date-alert">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={14} />
        Notify me when dates are confirmed
      </button>
      {open && (
        <form
          method="post"
          action="/api/events/alerts"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            setMessage("");
            try {
              const r = await fetch("/api/events/alerts", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                  },
                  body: JSON.stringify({
                    eventId: event.id,
                    email: f.get("email"),
                    consent: f.get("consent") === "on",
                    _gotcha: f.get("_gotcha"),
                  }),
                }),
                data = await r.json();
              if (!r.ok) throw Error(data.error || "Please try again.");
              setError(false);
              setMessage(data.message);
            } catch (e) {
              setError(true);
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <input type="hidden" name="eventId" value={event.id} />
          <p>
            One email when this directory records confirmed dates for{" "}
            {event.name}. Confirm your address by email; unsubscribe anytime.
          </p>
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label className="ev-form-consent">
            <input type="checkbox" name="consent" required />
            Email me about this event’s confirmed dates.
            <Link href="/politica-de-privacidade">Privacy policy</Link>
          </label>
          <label className="ev-honeypot" aria-hidden="true">
            Leave empty
            <input name="_gotcha" tabIndex={-1} autoComplete="off" />
          </label>
          <button className="ev-primary" disabled={busy}>
            {busy ? "Requesting…" : "Request date alert"}
          </button>
          {message && <p role={error ? "alert" : "status"}>{message}</p>}
        </form>
      )}
    </div>
  );
}
