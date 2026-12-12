"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Columns3, Plus, Search, Shuffle, X } from "lucide-react";
import {
  comparisonPrice,
  explorationLocation,
  surpriseEvent,
} from "@/lib/event-explore";
import {
  dateLabel,
  eventPath,
  filterEvents,
  initialEventFilters,
  reach,
  sortEvents,
  type DirectoryEvent,
} from "@/lib/events";
import { EventLogo } from "./EventPicks";

export function EventDiscoveryTools({
  events,
  allEvents,
  surprise,
  onSurprise,
  today,
}: {
  events: DirectoryEvent[];
  allEvents: DirectoryEvent[];
  surprise: DirectoryEvent | null;
  onSurprise(event: DirectoryEvent): void;
  today: string;
}) {
  const recent = useRef<string[]>([]),
    dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    opener = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false),
    [ids, setIds] = useState<string[]>([]),
    [query, setQuery] = useState(""),
    [choosing, setChoosing] = useState(true);
  const selected = ids.flatMap((id) => {
    const event = allEvents.find((event) => event.id === id);
    return event ? [event] : [];
  });
  const suggestions = useMemo(
    () =>
      sortEvents(
        filterEvents(
          allEvents,
          { ...initialEventFilters, search: query },
          today,
        ),
        "reach",
        today,
      )
        .filter((event) => !ids.includes(event.id))
        .slice(0, 5),
    [allEvents, query, ids, today],
  );
  const shuffle = () => {
    const event = surpriseEvent(events, recent.current);
    if (!event) return;
    recent.current = [...recent.current, event.id].slice(-8);
    onSurprise(event);
  };
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  };
  useEffect(() => {
    if (!open) {
      dialog.current?.close();
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    input.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  return (
    <>
      <div className="ev-explore-tools">
        <button
          type="button"
          className="ev-surprise-button"
          disabled={!events.length}
          onClick={shuffle}
        >
          <Shuffle size={16} aria-hidden /> Surprise me
        </button>
        <button
          type="button"
          className="ev-compare-button"
          onClick={() => {
            opener.current = document.activeElement as HTMLElement;
            setChoosing(true);
            setOpen(true);
          }}
        >
          <Columns3 size={16} aria-hidden /> Compare{" "}
          {ids.length > 0 && <span>{ids.length}</span>}
        </button>
      </div>
      {surprise && (
        <article
          className="ev-surprise-card"
          key={surprise.id}
          aria-label="Surprise event"
        >
          <EventLogo event={surprise} size={36} />
          <div className="ev-surprise-info">
            <h3>{surprise.name}</h3>
            <span>{explorationLocation(surprise)}</span>
            <span>{dateLabel(surprise)}</span>
          </div>
          <div className="ev-surprise-links">
            <Link href={eventPath(surprise)}>
              View event <ArrowUpRight size={14} />
            </Link>
            <button type="button" aria-label="Another event" onClick={shuffle}>
              <Shuffle size={17} />
            </button>
          </div>
        </article>
      )}
      <dialog
        ref={dialog}
        className="ev-dialog ev-compare-dialog"
        aria-labelledby="ev-compare-title"
        onCancel={close}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <div className="ev-compare-header">
          <h2 id="ev-compare-title">
            Compare <small>{selected.length}/3</small>
          </h2>
          <button type="button" aria-label="Close comparison" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {selected.length === 3 && (
          <span className="ev-compare-hint" aria-hidden>
            Swipe →
          </span>
        )}
        {selected.length < 3 && (
          <div className="ev-compare-picker">
            <label>
              <Search size={17} aria-hidden />
              <span className="sr-only">Add an event to compare</span>
              <input
                ref={input}
                type="search"
                value={query}
                autoComplete="off"
                placeholder="Add an event…"
                onFocus={() => setChoosing(true)}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setChoosing(true);
                }}
              />
            </label>
            {choosing && (
              <div
                className="ev-compare-suggestions"
                aria-label="Events to compare"
              >
                {suggestions.length ? (
                  suggestions.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      aria-label={`Add ${event.name} to comparison`}
                      onClick={() => {
                        setIds((previous) =>
                          previous.includes(event.id) || previous.length >= 3
                            ? previous
                            : [...previous, event.id],
                        );
                        setQuery("");
                        setChoosing(false);
                        input.current?.blur();
                      }}
                    >
                      <span>
                        <strong>{event.name}</strong>
                        <small>{explorationLocation(event)}</small>
                      </span>
                      <Plus size={16} aria-hidden />
                    </button>
                  ))
                ) : (
                  <p>No events found.</p>
                )}
              </div>
            )}
          </div>
        )}
        {selected.length > 0 && (
          <div className="ev-compare-scroll">
            <div
              className="ev-compare-grid"
              style={
                { "--compare-count": selected.length } as React.CSSProperties
              }
            >
              {selected.map((event) => {
                const price = comparisonPrice(event, today);
                return (
                  <article
                    className="ev-compare-card"
                    key={event.id}
                    aria-label={event.name}
                  >
                    <header>
                      <EventLogo event={event} size={30} />
                      <h3>{event.name}</h3>
                      <button
                        type="button"
                        aria-label={`Remove ${event.name} from comparison`}
                        onClick={() =>
                          setIds((previous) =>
                            previous.filter((id) => id !== event.id),
                          )
                        }
                      >
                        <X size={16} />
                      </button>
                    </header>
                    <dl>
                      <div>
                        <dt>Dates</dt>
                        <dd>
                          {dateLabel(event)}
                          <small>
                            {!event.start
                              ? "Dates TBA"
                              : event.dateStatus === "confirmed"
                                ? "Confirmed"
                                : "Needs confirmation"}
                          </small>
                        </dd>
                      </div>
                      <div>
                        <dt>Location</dt>
                        <dd>{explorationLocation(event)}</dd>
                      </div>
                      <div>
                        <dt>Format</dt>
                        <dd>{event.format || "TBA"}</dd>
                      </div>
                      <div>
                        <dt>Tickets</dt>
                        <dd>
                          {price}
                          {price !== "Price TBA" && (
                            <small>
                              Recorded {event.details!.priceFrom!.asOf}
                            </small>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Event index</dt>
                        <dd className="ev-compare-score">
                          {reach(event).score}
                          <small>/100</small>
                        </dd>
                      </div>
                    </dl>
                    <Link href={eventPath(event)} onClick={close}>
                      View event <ArrowUpRight size={14} aria-hidden />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
