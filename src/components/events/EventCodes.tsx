"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Search, Ticket } from "lucide-react";
import { dateLabel, eventPath, normalize, todayISO, type DirectoryEvent } from "@/lib/events";
import { compareEventPicks, hasActiveEventCode } from "@/lib/event-offers";
import { EventCodeButton } from "./EventPicks";

export function EventCodes({ events }: { events: DirectoryEvent[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const today = todayISO();
  const offers = events.filter((event) => hasActiveEventCode(event, today)).sort(compareEventPicks);
  if (!offers.length) return null;
  const filtered = offers.filter((event) =>
    normalize([event.name, event.city, event.editorial!.code].join(" ")).includes(normalize(query.trim())),
  );
  return (
    <details className="ev-codes" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Ticket size={17} aria-hidden />
        <span>Event codes</span>
        <span className="ev-codes-count">{offers.length}</span>
        <ChevronDown size={16} className="ev-codes-chevron" aria-hidden />
      </summary>
      {open && (
        <div className="ev-codes-content">
          {offers.length > 6 && (
            <label className="ev-codes-search">
              <Search size={16} aria-hidden />
              <span className="sr-only">Find an event code</span>
              <input type="search" placeholder="Find an event code…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
          {filtered.length ? (
            <ul className="ev-codes-list" aria-label="Available event codes" tabIndex={0}>
              {filtered.map((event) => {
                const offer = event.editorial!;
                return (
                  <li key={event.id}>
                    <div className="ev-code-heading">
                      <Link href={eventPath(event)}>{event.name}</Link>
                      <EventCodeButton code={offer.code} showCode />
                    </div>
                    <p className="ev-code-benefit">{offer.benefit}</p>
                    <div className="ev-code-meta">
                      <span>{event.city} · {dateLabel(event)}</span>
                      {offer.ticketURL && (
                        <a href={offer.ticketURL} target="_blank" rel="sponsored noopener noreferrer">
                          Tickets <ArrowUpRight size={13} aria-hidden />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="ev-codes-empty" role="status">No codes match your search.</p>}
        </div>
      )}
    </details>
  );
}
