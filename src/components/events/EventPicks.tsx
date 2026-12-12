"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { Copy, Check, ArrowUpRight } from "lucide-react";
import {
  compareEventPicks,
  hasActiveEventCode,
  visiblePick,
} from "@/lib/event-offers";
import {
  dateLabel,
  eventPath,
  todayISO,
  type DirectoryEvent,
} from "@/lib/events";
export function EventCodeButton({
  code,
  showCode = false,
}: {
  code: string;
  showCode?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="ev-code-copy"
      aria-label={"Copy code " + code}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setFailed(false);
        } catch {
          setFailed(true);
        }
      }}
    >
      {showCode && <code>{code}</code>}
      {copied ? (
        <Check size={14} aria-hidden />
      ) : (
        <Copy size={14} aria-hidden />
      )}
      <span
        className={showCode && !copied && !failed ? "sr-only" : undefined}
        aria-live="polite"
      >
        {copied ? "Copied" : failed ? "Select the code to copy" : "Copy code"}
      </span>
    </button>
  );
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
  const p = event.editorial;
  if (!p?.enabled || !visiblePick(event, todayISO())) return null;
  const codeActive = hasActiveEventCode(event, todayISO());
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
          <EventCodeButton code={p.code} />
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
  onRetry?: () => void;
}) {
  const picks = events
    .filter((e) => visiblePick(e, todayISO()))
    .sort(compareEventPicks);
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
