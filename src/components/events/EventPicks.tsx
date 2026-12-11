"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { Copy, Check, ArrowUpRight } from "lucide-react";
import {
  dateLabel,
  eventPath,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
export function visiblePick(e: DirectoryEvent, today = todayISO()) {
  return !!e.editorial?.enabled && (!e.end || e.end >= today);
}
export function EventLogo({
  event,
  size = 24,
}: {
  event: Pick<DirectoryEvent, "logoURL">;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [event.logoURL]);
  return event.logoURL && !failed ? (
    <Image
      unoptimized
      src={event.logoURL}
      width={size}
      height={size}
      alt=""
      className="ev-event-logo"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : null;
}
export function EventPickOffer({
  event,
  compact = false,
}: {
  event: DirectoryEvent;
  compact?: boolean;
}) {
  const p = event.editorial,
    [copied, setCopied] = useState(false);
  if (!p?.enabled || !visiblePick(event)) return null;
  const codeActive = !!p.code && (!p.expiresOn || p.expiresOn >= todayISO());
  return (
    <aside
      className={compact ? "ev-pick-offer compact" : "ev-pick-offer"}
      aria-label="3C Trix recommendation"
    >
      <span className="ev-pick-relationship">
        {p.ambassador ? "Ambassador partnership" : "Beatriz’s pick"}
      </span>
      {p.note && <p>{p.note}</p>}
      {codeActive && (
        <div className="ev-pick-code">
          <span>
            <b>{p.code}</b>
            {p.benefit && <small>{p.benefit}</small>}
          </span>
          <button
            type="button"
            aria-label={"Copy code " + p.code}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(p.code);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span aria-live="polite">{copied ? "Copied" : "Copy code"}</span>
          </button>
        </div>
      )}
      {codeActive && p.expiresOn && (
        <small className="ev-pick-expiry">
          Valid until {dateLabel({ start: p.expiresOn, end: p.expiresOn })}
        </small>
      )}
      <div className="ev-pick-links">
        {p.ticketURL && (
          <a
            href={p.ticketURL}
            target="_blank"
            rel={
              p.ambassador
                ? "sponsored noopener noreferrer"
                : "noopener noreferrer"
            }
          >
            Tickets <ArrowUpRight size={13} />
          </a>
        )}
        {(p.postURL || (compact && event.postURL)) && (
          <a href={p.postURL || event.postURL}>
            Read our post <ArrowUpRight size={13} />
          </a>
        )}
      </div>
    </aside>
  );
}
export function EventPicks({
  events,
  loading,
  error,
  onRetry,
}: {
  events: DirectoryEvent[];
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  const picks = events
    .filter((e) => visiblePick(e))
    .sort(
      (a, b) =>
        a.editorial!.order - b.editorial!.order ||
        (a.start || "9999").localeCompare(b.start || "9999") ||
        a.name.localeCompare(b.name),
    );
  return (
    <section className="ev-picks" aria-label="3C Trix picks">
      <p className="ev-picks-intro">
        Personal recommendations and ambassador offers. Independent of the Event
        index.
      </p>
      {loading ? (
        <p role="status">Loading recommendations…</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button onClick={onRetry}>Try again</button>
        </div>
      ) : !picks.length ? (
        <p>No recommendations published yet.</p>
      ) : (
        <div className="ev-picks-grid">
          {picks.map((e) => (
            <article key={e.id} className="ev-pick-card">
              <Link className="ev-pick-title" href={eventPath(e)}>
                <EventLogo event={e} size={32} />
                <h2>{e.name}</h2>
                <ArrowUpRight size={15} />
              </Link>
              <p className="ev-pick-meta">
                {[e.city, e.country].filter((s) => s && s !== "TBA").join(", ")}{" "}
                · {dateLabel(e)}
              </p>
              <EventPickOffer event={e} compact />
              <Link className="ev-pick-event" href={eventPath(e)}>
                View event <ArrowUpRight size={13} />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
