"use client";
import { trackEventAction } from "@/lib/events-tracking";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, Download } from "lucide-react";
import { makeEventICS, safeURL, type DirectoryEvent } from "@/lib/events";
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
  onCorrect,
}: {
  event: DirectoryEvent;
  onCorrect: () => void;
}) {
  const d = event.details,
    price = d?.priceFrom;
  let time = "Not published";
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
      <h3 id="ev-practical-title">Plan your visit</h3>
      <div className="ev-practical-grid">
        <div>
          <span>Start time</span>
          <strong>{time}</strong>
          <small>
            {event.timeZone
              ? event.timeZone + " · local city timezone"
              : d?.startsAt
                  ?.match(/(Z|[+-]\d\d:?\d\d)$/)?.[1]
                  ?.replace(/^Z$/, "UTC")
                  ?.replace(/^([+-])/, "UTC$1") || "Time zone not recorded"}
          </small>
        </div>
        <div>
          <span>Venue</span>
          <strong>{d?.venueName || "Not yet recorded"}</strong>
          <small>{d?.venueAddress || "Street address not yet recorded"}</small>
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
              : "Price not yet recorded"}
          </strong>
          {price && (
            <small>
              {price.label} · {price.tax} · checked {price.asOf}
              {price.validUntil ? " · valid until " + price.validUntil : ""}
            </small>
          )}
          {d?.ticketTypes?.length ? (
            <small>{d.ticketTypes.join(" · ")}</small>
          ) : (
            <small>Ticket types not yet recorded</small>
          )}
          <LinkOut href={d?.ticketURL}>Tickets / registration</LinkOut>
        </div>
        <div>
          <span>Programme</span>
          <LinkOut href={d?.agendaURL}>Agenda / programme</LinkOut>
          <LinkOut href={d?.speakersURL}>Speakers</LinkOut>
          {d?.speakers?.length ? (
            <small>{d.speakers.join(" · ")}</small>
          ) : (
            <small>
              {d?.speakersURL
                ? "View the organiser’s latest speaker information."
                : "Speaker list not yet recorded."}
            </small>
          )}
          {!d?.agendaURL && <small>Agenda not yet recorded.</small>}
        </div>
      </div>
      {d?.qualification && (
        <p className="ev-practical-note">{d.qualification}</p>
      )}
      <p className="ev-practical-note">
        Missing details are not estimates. Check the organiser’s current booking
        conditions.
        {event.detailsSources?.map((s, i) => (
          <span key={i}>
            {" "}
            <LinkOut href={s.url}>Official source · {s.asOf}</LinkOut>
          </span>
        ))}
      </p>
      <button
        type="button"
        className="ev-inline-correction"
        onClick={onCorrect}
      >
        Suggest a correction for this event <ArrowUpRight size={12} />
      </button>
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
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            setMessage("");
            try {
              const r = await fetch("/api/events/alerts", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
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
