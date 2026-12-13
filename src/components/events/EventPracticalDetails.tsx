"use client";
import { trackEventAction } from "@/lib/events-tracking";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, Download } from "lucide-react";
import {
  makeEventICS,
  safeURL,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
import { currentEventPrice } from "@/lib/event-data-quality";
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
export function EventPracticalDetails({ event }: { event: DirectoryEvent }) {
  const d = event.details,
    price = currentEventPrice(event, todayISO());
  let time = "Time TBA";
  if (d?.startsAt) {
    time =
      /(?:[zZ]|[+-]\d\d:?\d\d)$/.test(d.startsAt) &&
      event.timeZone &&
      Number.isFinite(new Date(d.startsAt).getTime())
        ? new Intl.DateTimeFormat("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: event.timeZone,
          }).format(new Date(d.startsAt))
        : d.startsAt.slice(11, 16);
  }
  const address =
    d?.venueAddress ||
    [d?.venueName, event.city, event.country].filter(Boolean).join(", ");
  const map = d?.venueName
    ? "https://www.google.com/maps/search/?" +
      new URLSearchParams({ api: "1", query: address })
    : undefined;
  return (
    <section className="ev-practical" aria-labelledby="ev-practical-title">
      <h3 id="ev-practical-title">At a glance</h3>
      <div className="ev-practical-grid">
        <div>
          <span>Start time</span>
          <strong>{time}</strong>
          <small>
            {event.timeZone
              ? event.timeZone
              : d?.startsAt
                  ?.match(/(Z|[+-]\d\d:?\d\d)$/)?.[1]
                  ?.replace(/^Z$/, "UTC")
                  ?.replace(/^([+-])/, "UTC$1") || ""}
          </small>
        </div>
        <div>
          <span>Venue</span>
          <strong>{d?.venueName || "Venue TBA"}</strong>
          {d?.venueAddress && <small>{d.venueAddress}</small>}
          <LinkOut href={map}>Venue map</LinkOut>
        </div>
        <div>
          <span>Tickets</span>
          <strong>
            {price
              ? "From " +
                new Intl.NumberFormat("en-GB", {
                  style: "currency",
                  currency: price.currency,
                  maximumFractionDigits: 2,
                }).format(price.amount)
              : "Price TBA"}
          </strong>
          {price && (
            <small>
              {price.label} · {price.tax} · checked {price.asOf}
              {price.validUntil ? " · valid until " + price.validUntil : ""}
            </small>
          )}
          {d?.ticketTypes?.length ? (
            <small>{d.ticketTypes.join(" · ")}</small>
          ) : null}
          <LinkOut href={d?.ticketURL}>Tickets / registration</LinkOut>
        </div>
        <div>
          <span>Programme</span>
          <LinkOut href={d?.agendaURL}>Agenda / programme</LinkOut>
          <LinkOut href={d?.speakersURL}>Speakers</LinkOut>
          {d?.speakers?.length ? (
            d.speakers.length > 3 ? (
              <details className="ev-speaker-list">
                <summary>Speakers ({d.speakers.length})</summary>
                <ul>
                  {d.speakers.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </details>
            ) : (
              <small>{d.speakers.join(" · ")}</small>
            )
          ) : null}
          {!d?.agendaURL && !d?.speakersURL && !d?.speakers?.length && (
            <strong>Programme TBA</strong>
          )}
        </div>
      </div>
      {d?.qualification && (
        <p className="ev-practical-note">{d.qualification}</p>
      )}
      {!event.start && <DateAlert event={event} />}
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
