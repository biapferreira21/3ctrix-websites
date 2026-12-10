"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  dateLabel,
  eventCount,
  eventPath,
  inWeek,
  shiftDay,
  todayISO,
  weekStart,
  type DirectoryEvent,
} from "@/lib/events";
export function WeeklyAgenda({
  events,
  month,
}: {
  events: DirectoryEvent[];
  month: string;
}) {
  const today = todayISO(),
    [start, setStart] = useState(
      weekStart(month === today.slice(0, 7) ? today : month + "-01"),
    );
  const items = inWeek(events, start);
  return (
    <section className="ev-weekly" aria-label="Weekly event agenda">
      <div className="ev-weekly-heading">
        <button
          type="button"
          aria-label="Previous week"
          onClick={() => setStart((s) => shiftDay(s, -7))}
        >
          <ChevronLeft size={18} />
        </button>
        <h3>{dateLabel({ start, end: shiftDay(start, 6) })}</h3>
        <button
          type="button"
          aria-label="Next week"
          onClick={() => setStart((s) => shiftDay(s, 7))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="ev-weekly-jump">
        <label>
          Week of
          <input
            type="date"
            value={start}
            onChange={(e) =>
              e.target.value && setStart(weekStart(e.target.value))
            }
          />
        </label>
        <button type="button" onClick={() => setStart(weekStart(today))}>
          This week
        </button>
      </div>
      <p>
        {eventCount(items.length)} · Each event appears once with its full date
        range.
      </p>
      <div className="ev-weekly-list">
        {items.map((e) => (
          <Link key={e.id} href={eventPath(e)} prefetch={false}>
            <strong>{e.name}</strong>
            <span>{dateLabel(e)}</span>
            <span>
              {[e.city, e.countryCode ? e.country : ""]
                .filter(Boolean)
                .join(", ") || "Location TBA"}
            </span>
            <small>
              {e.dateStatus === "confirmed"
                ? "Confirmed dates"
                : "Dates need confirmation"}
            </small>
          </Link>
        ))}
      </div>
      {!items.length && (
        <p>No events listed for this week. Try the next week.</p>
      )}
    </section>
  );
}
