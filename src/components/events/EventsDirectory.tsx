"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Info,
  Layers3,
  ListFilter,
  MapPin,
  Search,
  Trophy,
  X,
} from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import {
  calendarLink,
  categories,
  categoryColors,
  dateLabel,
  filterEvents,
  metricNames,
  monthDays,
  numberLabel,
  onDay,
  reach,
  safeURL,
  sortEvents,
  todayISO,
  type DirectoryEvent,
  type EventFilters,
} from "@/lib/events";

const EventGlobe = dynamic(() => import("./EventGlobe"), {
  ssr: false,
  loading: () => (
    <div className="ev-globe-loading">Bringing the world into view…</div>
  ),
});
const views = [
  { id: "ranking", label: "Ranking", icon: Trophy },
  { id: "map", label: "World map", icon: Globe2 },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "categories", label: "Categories", icon: Layers3 },
] as const;
type View = (typeof views)[number]["id"];
const initialFilters: EventFilters = {
  search: "",
  category: "",
  country: "",
  period: "upcoming",
  confirmed: false,
  format: "",
};
const fullNumber = (n: number) => new Intl.NumberFormat("en-GB").format(n);
function External({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const url = safeURL(href);
  return url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
      <ArrowUpRight size={14} aria-hidden />
    </a>
  ) : (
    <span>{children}</span>
  );
}
function Category({ name }: { name: string }) {
  return (
    <span
      className="ev-category"
      style={
        {
          "--category-color": categoryColors[name] || categoryColors.Tech,
        } as React.CSSProperties
      }
    >
      <i />
      {name}
    </span>
  );
}
function DateState({ event }: { event: DirectoryEvent }) {
  return event.dateStatus === "confirmed" ? (
    <span className="ev-date-state confirmed">
      <Check size={11} aria-hidden /> Confirmed dates
    </span>
  ) : (
    <span className="ev-date-state">
      {event.dateStatus === "tba"
        ? "To be announced"
        : event.dateStatus === "unverified"
          ? "Needs verification"
          : "Provisional dates"}
    </span>
  );
}
function Reach({ event }: { event: DirectoryEvent }) {
  const r = reach(event);
  return r.score === null ? (
    <span className="ev-unmeasured">Not measured</span>
  ) : (
    <span className="ev-reach">
      <b>{r.score}</b>
      <span className="ev-reach-track">
        <i style={{ width: r.score + "%" }} />
      </span>
      <small>{r.signals}/4 signals</small>
    </span>
  );
}

export function EventsDirectory({
  total,
  measured,
}: {
  total: number;
  measured: number;
}) {
  const [data, setData] = useState<DirectoryEvent[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<View>("ranking"),
    [filters, setFilters] = useState(initialFilters),
    [sort, setSort] = useState("reach"),
    [page, setPage] = useState(0),
    [advanced, setAdvanced] = useState(false);
  const [selected, setSelected] = useState<string | null>(null),
    [method, setMethod] = useState(false),
    [month, setMonth] = useState(todayISO().slice(0, 7)),
    [day, setDay] = useState<string | null>(null),
    [place, setPlace] = useState<string | null>(null),
    [urlReady, setUrlReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    dayDialog = useRef<HTMLDialogElement>(null),
    methodDialog = useRef<HTMLDialogElement>(null),
    opener = useRef<HTMLElement | null>(null);
  const event = useMemo(
    () => data.find((e) => e.id === selected),
    [data, selected],
  );
  const [mapLimit, setMapLimit] = useState(60);
  useEffect(() => {
    const read = () => {
      const p = new URLSearchParams(location.search);
      const v = p.get("view");
      if (views.some((x) => x.id === v)) setView(v as View);
      setFilters({
        ...initialFilters,
        search: p.get("q") || "",
        category: p.get("category") || "",
        country: p.get("country") || "",
        period: p.get("period") ?? "upcoming",
        format: p.get("format") || "",
        confirmed: p.get("confirmed") === "1",
      });
      setSelected(p.get("event"));
      setSort(p.get("sort") || "reach");
    };
    read();
    setUrlReady(true);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  useEffect(() => {
    if (!urlReady) return;
    const p = new URLSearchParams();
    if (view !== "ranking") p.set("view", view);
    if (filters.search) p.set("q", filters.search);
    if (filters.category) p.set("category", filters.category);
    if (filters.country) p.set("country", filters.country);
    if (filters.period !== "upcoming") p.set("period", filters.period);
    if (filters.format) p.set("format", filters.format);
    if (filters.confirmed) p.set("confirmed", "1");
    if (sort !== "reach") p.set("sort", sort);
    if (selected) p.set("event", selected);
    history.replaceState(null, "", location.pathname + (p.size ? "?" + p : ""));
  }, [urlReady, view, filters, sort, selected]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch("/events/catalogue.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((rows) => {
        setData(rows);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name !== "AbortError") {
          setError("The catalogue could not be loaded. Please try again.");
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    setPage(0);
    setPlace(null);
    setDay(null);
  }, [filters, sort]);
  useEffect(() => {
    setMapLimit(60);
  }, [place, filters]);
  useEffect(() => {
    if (/^\d{4}-\d{2}$/.test(filters.period)) setMonth(filters.period);
  }, [filters.period]);
  useEffect(() => {
    if (!event && !method && !day) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [event, method, day]);
  useEffect(() => {
    const d = dayDialog.current;
    if (day && !d?.open) d?.showModal();
    else if (!day && d?.open) d.close();
  }, [day]);
  useEffect(() => {
    const d = dialog.current;
    if (event && !d?.open) d?.showModal();
    else if (!event && d?.open) d.close();
  }, [event]);
  useEffect(() => {
    const d = methodDialog.current;
    if (method && !d?.open) d?.showModal();
    else if (!method && d?.open) d.close();
  }, [method]);
  const openEvent = useCallback((id: string) => {
    opener.current = document.activeElement as HTMLElement;
    setSelected(id);
  }, []);
  const closeEvent = () => {
    setSelected(null);
    requestAnimationFrame(() => opener.current?.focus());
  };
  const patch = (key: keyof EventFilters, value: string | boolean) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const filtered = useMemo(() => filterEvents(data, filters), [data, filters]),
    sorted = useMemo(() => sortEvents(filtered, sort), [filtered, sort]);
  const mapEvents = place
    ? filtered.filter(
        (e) =>
          place ===
          (e.precision === "country"
            ? e.country + " · country reference"
            : e.city + ", " + e.country),
      )
    : sorted;
  const countries = useMemo(
    () =>
      [
        ...new Map(
          data
            .filter((e) => e.countryCode)
            .map((e) => [e.countryCode, e.country]),
        ).entries(),
      ].sort((a, b) => a[1].localeCompare(b[1])),
    [data],
  );
  const periods = useMemo(
    () =>
      [
        ...new Set(data.flatMap((e) => (e.start ? [e.start.slice(0, 7)] : []))),
      ].sort(),
    [data],
  );
  const count = (name: string) =>
    data.filter((e) => e.topics.includes(name)).length;
  const activeFilters = !!(
    filters.category ||
    filters.country ||
    filters.confirmed ||
    filters.format ||
    filters.period !== "upcoming" ||
    filters.search
  );
  const monthTitle = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(month + "-01T12:00:00Z"));
  const changeMonth = (offset: number) => {
    const d = new Date(month + "-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + offset);
    setMonth(d.toISOString().slice(0, 7));
    setDay(null);
  };
  const row = (e: DirectoryEvent, index?: number) => (
    <button
      type="button"
      className="ev-row"
      key={e.id}
      onClick={() => openEvent(e.id)}
    >
      {index !== undefined && (
        <span className="ev-rank">
          {reach(e).score === null ? "—" : String(index + 1).padStart(2, "0")}
        </span>
      )}
      <span className="ev-event-cell">
        <span
          className="ev-monogram"
          style={
            {
              "--category-color":
                categoryColors[e.category] || categoryColors.Tech,
            } as React.CSSProperties
          }
        >
          {e.name
            .replace(/[^\p{L}\p{N}]/gu, "")
            .slice(0, 2)
            .toUpperCase()}
        </span>
        <span>
          <strong>{e.name}</strong>
          <small>
            <MapPin size={11} aria-hidden />
            {e.city || e.country || "Location TBA"}
            {e.city && e.countryCode ? ", " + e.country : ""}
          </small>
        </span>
      </span>
      <span className="ev-table-category">
        <Category name={e.category} />
      </span>
      <span className="ev-table-date">
        {dateLabel(e)}
        <DateState event={e} />
      </span>
      <span className="ev-table-audience">
        {e.followers !== null ? (
          <>
            <b>{numberLabel(e.followers)}</b>
            <small>
              {e.audienceScope === "organizer"
                ? "Organisation page"
                : e.audienceScope === "series"
                  ? "Series page"
                  : "LinkedIn followers"}
            </small>
          </>
        ) : (
          <span className="ev-unmeasured">Not available</span>
        )}
      </span>
      <Reach event={e} />
      <ArrowUpRight size={15} className="ev-row-arrow" aria-hidden />
    </button>
  );
  return (
    <div className="events-app">
      <header className="ev-header">
        <Link href="/" className="ev-brand" aria-label="3C Trix home">
          <Logo size={35} showName={false} />
          <b>3C Trix</b>
        </Link>
        <span className="ev-header-divider">/</span>
        <Link href="/events" className="ev-header-title">
          Events
        </Link>
        <span className="ev-edition">2026 — 2027</span>
        <Link href="/" className="ev-studio-link">
          Back to the studio <ArrowUpRight size={14} />
        </Link>
      </header>
      <aside className="ev-sidebar">
        <div className="ev-nav-label">DISCOVER</div>
        <nav aria-label="Event views">
          {views.map((v) => (
            <button
              type="button"
              key={v.id}
              aria-current={view === v.id ? "page" : undefined}
              onClick={() => {
                setView(v.id);
                setPlace(null);
              }}
              className={view === v.id ? "active" : ""}
            >
              <v.icon size={17} />
              {v.label}
            </button>
          ))}
        </nav>
        <div className="ev-collections">
          <div className="ev-nav-label">COLLECTIONS</div>
          {categories.map((c) => (
            <button
              type="button"
              key={c}
              className={filters.category === c ? "selected" : ""}
              onClick={() => {
                patch("category", filters.category === c ? "" : c);
                setView("ranking");
              }}
            >
              <Category name={c} />
              <span>{loading ? "—" : count(c)}</span>
            </button>
          ))}
        </div>
        <div className="ev-side-note">
          <span className="ev-live-dot" /> A world of possibilities.
          <br />
          <span>Curated by 3C Trix.</span>
          <button type="button" onClick={() => setMethod(true)}>
            About the index <ArrowUpRight size={12} />
          </button>
        </div>
      </aside>
      <main id="content" className="ev-main">
        <section className="ev-hero">
          <div>
            <div className="ev-eyebrow">
              <span /> THE EVENTS INDEX
            </div>
            <h1>
              Find your next <em>big idea.</em>
            </h1>
            <p>
              The people, places and conversations moving technology forward.
              <br className="ev-desktop-break" /> Explore your world. Make your
              next connection.
            </p>
          </div>
          <div className="ev-hero-stat">
            <b>{fullNumber(total)}</b>
            <span>events. One place to explore.</span>
            <div>
              <span>7 fields</span>
              <i /> <span>2026–2027</span>
            </div>
          </div>
        </section>
        <div className="ev-toolbar">
          <label className="ev-search">
            <Search size={18} aria-hidden />
            <span className="sr-only">Search events</span>
            <input
              type="search"
              value={filters.search}
              placeholder="Search events, cities, ideas…"
              onChange={(e) => patch("search", e.target.value)}
            />
            <kbd>⌕</kbd>
          </label>
          <button
            type="button"
            onClick={() => setAdvanced(!advanced)}
            aria-expanded={advanced}
            className={advanced ? "ev-filter active" : "ev-filter"}
          >
            <ListFilter size={16} />
            Filters{activeFilters && <i />}
          </button>
        </div>
        {advanced && (
          <div className="ev-filters">
            <label>
              Category
              <select
                aria-label="Category"
                value={filters.category}
                onChange={(e) => patch("category", e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Country
              <select
                aria-label="Country"
                value={filters.country}
                onChange={(e) => patch("country", e.target.value)}
              >
                <option value="">Everywhere</option>
                {countries.map(([code, name]) => (
                  <option value={code} key={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              When
              <select
                aria-label="When"
                value={filters.period}
                onChange={(e) => patch("period", e.target.value)}
              >
                <option value="upcoming">Upcoming & dates TBA</option>
                <option value="">All dates</option>
                <option value="tba">Dates to be announced</option>
                {periods.map((p) => (
                  <option key={p} value={p}>
                    {new Intl.DateTimeFormat("en-GB", {
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    }).format(new Date(p + "-01T12:00:00Z"))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Format
              <select
                aria-label="Format"
                value={filters.format}
                onChange={(e) => patch("format", e.target.value)}
              >
                <option value="">Every format</option>
                {["In person", "Hybrid", "Online", "To be confirmed"].map(
                  (f) => (
                    <option key={f}>{f}</option>
                  ),
                )}
              </select>
            </label>
            <label className="ev-check">
              <input
                type="checkbox"
                checked={filters.confirmed}
                onChange={(e) => patch("confirmed", e.target.checked)}
              />
              Confirmed dates only
            </label>
          </div>
        )}
        <div className="ev-category-strip">
          <button
            type="button"
            aria-pressed={!filters.category}
            onClick={() => patch("category", "")}
          >
            All events
          </button>
          {categories.map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={filters.category === c}
              onClick={() => patch("category", filters.category === c ? "" : c)}
            >
              <Category name={c} />
            </button>
          ))}
        </div>
        {loading ? (
          <div className="ev-loading" role="status">
            Loading the events index…
            <div />
            <div />
            <div />
          </div>
        ) : error ? (
          <div className="ev-empty" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="ev-results-heading">
              <h2>
                {view === "ranking"
                  ? "The events leaderboard"
                  : view === "map"
                    ? "A world of events"
                    : view === "calendar"
                      ? "Make room for what’s next"
                      : "Follow your curiosity"}
              </h2>
              <span aria-live="polite">
                {fullNumber(filtered.length)} events
              </span>
              {activeFilters && (
                <button
                  type="button"
                  className="ev-clear"
                  onClick={() => setFilters(initialFilters)}
                >
                  Clear filters <X size={12} />
                </button>
              )}
              {view === "ranking" && (
                <label className="ev-sort">
                  <ArrowDownUp size={13} />
                  <span className="sr-only">Sort events</span>
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="reach">Relevance · reach index</option>
                    <option value="audience">Event / series followers</option>
                    <option value="attendance">Previous attendance</option>
                    <option value="date">Next date</option>
                    <option value="name">A–Z</option>
                  </select>
                </label>
              )}
            </div>
            {!filtered.length ? (
              <div className="ev-empty">
                <Search size={25} />
                <h3>No events found, yet.</h3>
                <p>Try a different idea, city or filter.</p>
                <button
                  type="button"
                  onClick={() => setFilters(initialFilters)}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {view === "ranking" && (
                  <>
                    <div className="ev-ranking-note">
                      <span>Discover by reach. Decide by fit.</span>
                      <button type="button" onClick={() => setMethod(true)}>
                        <Info size={13} />
                        How relevance works
                      </button>
                    </div>
                    <div
                      className="ev-table"
                      role="region"
                      aria-label="Event ranking"
                    >
                      <div className="ev-table-head">
                        <span>#</span>
                        <span>Event</span>
                        <span>Field</span>
                        <span>Next edition</span>
                        <span>Page audience</span>
                        <span>Reach index</span>
                        <span />
                      </div>
                      {sorted
                        .slice(page * 30, (page + 1) * 30)
                        .map((e, i) => row(e, page * 30 + i))}
                    </div>
                    <div className="ev-pagination">
                      <span>
                        {page * 30 + 1}–
                        {Math.min((page + 1) * 30, filtered.length)} of{" "}
                        {fullNumber(filtered.length)}
                      </span>
                      <button
                        type="button"
                        aria-label="Previous page"
                        disabled={!page}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        <ChevronLeft size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next page"
                        disabled={(page + 1) * 30 >= filtered.length}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </>
                )}
                {view === "map" && (
                  <>
                    <div className="ev-map-panel">
                      <EventGlobe
                        events={filtered}
                        onPlace={setPlace}
                        onEvent={openEvent}
                        selectedPlace={place}
                      />
                      <div className="ev-map-caption">
                        <span>
                          <i />
                          {fullNumber(
                            filtered.filter((e) => e.coordinates).length,
                          )}{" "}
                          mapped events
                        </span>
                        <p>
                          Drag to explore · scroll or pinch to zoom · click a
                          location
                        </p>
                      </div>
                    </div>
                    <div className="ev-map-list-heading">
                      <h3>{place || "Explore a place"}</h3>
                      {place ? (
                        <button type="button" onClick={() => setPlace(null)}>
                          Show all locations <X size={13} />
                        </button>
                      ) : (
                        <span>
                          City pins are approximate. Country reference points
                          are labelled.
                        </span>
                      )}
                    </div>
                    <div className="ev-place-list">
                      {mapEvents.slice(0, mapLimit).map((e) => (
                        <button
                          type="button"
                          key={e.id}
                          onClick={() => openEvent(e.id)}
                        >
                          <Category name={e.category} />
                          <strong>{e.name}</strong>
                          <span>
                            {e.city || e.country} · {dateLabel(e)}
                          </span>
                          <ArrowUpRight size={15} />
                        </button>
                      ))}
                    </div>
                    {mapEvents.length > mapLimit && (
                      <button
                        type="button"
                        className="ev-show-more"
                        onClick={() => setMapLimit((n) => n + 60)}
                      >
                        Show more events ({mapEvents.length - mapLimit}{" "}
                        remaining) <ArrowRight size={14} />
                      </button>
                    )}
                    <p className="ev-footnote">
                      {filtered.filter((e) => !e.coordinates).length} online or
                      unlocated events remain available in the ranking and
                      calendar.
                    </p>
                  </>
                )}
                {view === "calendar" && (
                  <>
                    <div className="ev-calendar-top">
                      <h3>{monthTitle}</h3>
                      <div>
                        <button
                          type="button"
                          aria-label="Previous month"
                          onClick={() => changeMonth(-1)}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMonth(todayISO().slice(0, 7));
                            setDay(null);
                          }}
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          aria-label="Next month"
                          onClick={() => changeMonth(1)}
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                      <label className="sr-only" htmlFor="ev-month">
                        Jump to month
                      </label>
                      <input
                        id="ev-month"
                        type="month"
                        value={month}
                        onChange={(e) => {
                          if (e.target.value) {
                            setMonth(e.target.value);
                            setDay(null);
                          }
                        }}
                      />
                    </div>
                    <div className="ev-calendar">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                        (d) => (
                          <div className="ev-weekday" key={d}>
                            {d}
                          </div>
                        ),
                      )}
                      {monthDays(month).map((date) => {
                        const events = onDay(filtered, date);
                        return (
                          <div
                            className={
                              "ev-day" +
                              (date.slice(0, 7) !== month ? " outside" : "") +
                              (day === date ? " selected" : "") +
                              (date === todayISO() ? " today" : "")
                            }
                            key={date}
                          >
                            <button
                              type="button"
                              className="ev-day-number"
                              aria-label={`${date}, ${events.length} events`}
                              onClick={() => setDay(date)}
                            >
                              {Number(date.slice(8))}
                            </button>
                            {events.slice(0, 2).map((e) => (
                              <button
                                type="button"
                                title={e.name}
                                key={e.id}
                                className={
                                  "ev-calendar-event " +
                                  (e.dateStatus !== "confirmed"
                                    ? "provisional"
                                    : "")
                                }
                                style={{
                                  borderColor: categoryColors[e.category],
                                }}
                                onClick={() => openEvent(e.id)}
                              >
                                {e.name}
                              </button>
                            ))}
                            {events.length > 2 && (
                              <button
                                type="button"
                                className="ev-more-day"
                                aria-label={`View all ${events.length} events on ${date}`}
                                onClick={() => setDay(date)}
                              >
                                +{events.length - 2} more
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="ev-calendar-key">
                      Solid border: confirmed dates <span /> Dashed border:
                      dates need verification. Multi-day events appear on every
                      day.
                    </div>
                    <div className="ev-calendar-undated">
                      <h3>Still on the horizon</h3>
                      <p>
                        {filtered.filter((e) => !e.start).length} events have
                        dates to be announced.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          patch("period", "tba");
                          setView("ranking");
                        }}
                      >
                        Explore events with dates TBA <ArrowRight size={15} />
                      </button>
                    </div>
                  </>
                )}
                {view === "categories" && (
                  <div className="ev-category-grid">
                    {categories
                      .filter(
                        (c) => !filters.category || filters.category === c,
                      )
                      .map((c) => {
                        const items = sortEvents(
                          filtered.filter((e) => e.topics.includes(c)),
                          "reach",
                        );
                        return (
                          <section
                            key={c}
                            style={
                              {
                                "--category-color": categoryColors[c],
                              } as React.CSSProperties
                            }
                          >
                            <div className="ev-collection-head">
                              <Category name={c} />
                              <span>{items.length} events</span>
                            </div>
                            <h3>
                              {
                                {
                                  AI: "Intelligence, in the making.",
                                  Crypto: "Beyond the next block.",
                                  Tech: "What comes next.",
                                  Fintech: "The future of money.",
                                  Software: "Built by curious minds.",
                                  Robotics: "Ideas in motion.",
                                  Automation: "A smarter way forward.",
                                }[c]
                              }
                            </h3>
                            {items.slice(0, 4).map((e) => (
                              <button
                                type="button"
                                key={e.id}
                                onClick={() => openEvent(e.id)}
                              >
                                <strong>{e.name}</strong>
                                <span>
                                  {e.city || e.country} ·{" "}
                                  {e.start ? e.start.slice(0, 7) : "Dates TBA"}
                                </span>
                                <ArrowUpRight size={15} />
                              </button>
                            ))}
                            <button
                              type="button"
                              className="ev-collection-all"
                              onClick={() => {
                                patch("category", c);
                                setView("ranking");
                              }}
                            >
                              Explore {c} <ArrowRight size={15} />
                            </button>
                          </section>
                        );
                      })}
                  </div>
                )}
              </>
            )}
          </>
        )}
        <footer className="ev-footer">
          <span>3C Trix / Curiosity, connected.</span>
          <button type="button" onClick={() => setMethod(true)}>
            Sources & methodology
          </button>
          <span>Catalogue snapshot · 9 Dec 2026</span>
          <Link href="/#contact">
            Suggest a correction <ArrowUpRight size={12} />
          </Link>
        </footer>
        <noscript>
          <p>
            This explorer needs JavaScript.{" "}
            <a href="/events/catalogue.json">
              Download the full public catalogue
            </a>{" "}
            to browse the source data.
          </p>
        </noscript>
      </main>
      <dialog
        ref={dialog}
        className="ev-dialog"
        aria-labelledby="ev-detail-title"
        onCancel={closeEvent}
        onClick={(e) => {
          if (e.target === dialog.current) closeEvent();
        }}
      >
        {event && (
          <>
            <div className="ev-dialog-top">
              <Category name={event.category} />
              <button
                type="button"
                aria-label="Close event"
                onClick={closeEvent}
              >
                <X size={19} />
              </button>
            </div>
            <h2 id="ev-detail-title">{event.name}</h2>
            <p className="ev-detail-location">
              <MapPin size={15} />
              {event.city || "Location TBA"}
              {event.countryCode ? ", " + event.country : ""}{" "}
              <span>· {event.format}</span>
            </p>
            <div className="ev-detail-dates">
              <CalendarDays size={20} />
              <div>
                <b>{dateLabel(event)}</b>
                <DateState event={event} />
              </div>
              {calendarLink(event) && (
                <External
                  href={calendarLink(event)!}
                  className="ev-add-calendar"
                >
                  Add to calendar
                </External>
              )}
            </div>
            <p className="ev-description">{event.description}</p>
            {event.descriptionSource && (
              <External
                href={event.descriptionSource}
                className="ev-description-source"
              >
                Based on the official event overview
              </External>
            )}
            <div className="ev-detail-topics">
              {event.topics.map((t) => (
                <Category key={t} name={t} />
              ))}
            </div>
            <section className="ev-evidence">
              <div>
                <h3>Relevance, with context.</h3>
                <button type="button" onClick={() => setMethod(true)}>
                  <Info size={14} /> Methodology
                </button>
              </div>
              <div className="ev-score-summary">
                <Reach event={event} />
                <p>
                  {reach(event).score === null
                    ? "No comparable event or series audience data yet."
                    : "Reach index · a discovery signal, not a quality rating."}
                </p>
              </div>
              {event.metrics.length ? (
                event.metrics.map((m, i) => (
                  <div className="ev-metric" key={i}>
                    <div>
                      <strong>{fullNumber(m.value)}</strong>
                      <span>{metricNames[m.type]}</span>
                    </div>
                    <div>
                      <External href={m.source}>
                        {m.label || "View source"}
                      </External>
                      <small>
                        {m.scope === "organizer"
                          ? "Organisation / network — excluded from index"
                          : m.scope === "series"
                            ? "Event series — not this local edition"
                            : "Event page / edition"}{" "}
                        · {m.edition ? `Edition ${m.edition} · ` : ""}as of{" "}
                        {m.asOf}
                      </small>
                      {m.qualification && <small>{m.qualification}</small>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="ev-footnote">
                  Audience metrics have not been collected for this event.
                  Missing data does not mean low relevance.
                </p>
              )}
            </section>
            <details className="ev-source-details">
              <summary>Dates, location & sources</summary>
              <p>
                <b>Dates:</b> {event.dateNote}
              </p>
              {event.notes && <p>{event.notes}</p>}
              <p>
                <b>Last recorded check:</b> {event.verifiedAt || "Not recorded"}
                . The catalogue is a snapshot; verify current details before
                booking.
              </p>
              <p>
                <b>Map precision:</b>{" "}
                {event.precision === "city"
                  ? "City centre, not the event venue"
                  : event.precision === "country"
                    ? "Country reference point; exact city not mapped"
                    : "Online or location not established"}
                .
              </p>
              <p>
                Descriptions summarise the catalogue fields unless an official
                source is cited. Original verification notes are preserved in
                their source language.
              </p>
              {event.linkedin && (
                <External href={event.linkedin}>LinkedIn page</External>
              )}
              {Object.entries(event.socials).map(([name, url]) => (
                <External key={name} href={url}>
                  {name}
                </External>
              ))}
            </details>
            <div className="ev-detail-actions">
              {event.website ? (
                <External href={event.website} className="ev-primary">
                  Visit official website
                </External>
              ) : (
                <span>Official website to be verified</span>
              )}
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(location.href)
                    .then(() => {
                      const n = document.getElementById("ev-copy-message");
                      if (n) n.textContent = "Link copied";
                    })
                    .catch(() => {
                      const n = document.getElementById("ev-copy-message");
                      if (n)
                        n.textContent = "Copy the URL from your address bar.";
                    });
                }}
              >
                Share event
              </button>
              <span id="ev-copy-message" role="status" />
            </div>
          </>
        )}
      </dialog>
      <dialog
        ref={dayDialog}
        className="ev-dialog ev-day-dialog"
        aria-labelledby="ev-day-title"
        onCancel={() => setDay(null)}
        onClick={(e) => {
          if (e.target === dayDialog.current) setDay(null);
        }}
      >
        {day && (
          <>
            <div className="ev-dialog-top">
              <span className="ev-eyebrow">YOUR DAY, EXPLORED</span>
              <button
                type="button"
                aria-label="Close day"
                onClick={() => setDay(null)}
              >
                <X size={19} />
              </button>
            </div>
            <h2 id="ev-day-title">{dateLabel({ start: day, end: day })}</h2>
            <p className="ev-day-count">
              {onDay(filtered, day).length} events · select any event to explore
            </p>
            <div className="ev-day-agenda">
              {onDay(filtered, day).length ? (
                onDay(filtered, day).map((e) => (
                  <button
                    type="button"
                    key={e.id}
                    onClick={() => openEvent(e.id)}
                  >
                    <Category name={e.category} />
                    <strong>{e.name}</strong>
                    <span>
                      {[e.city, e.country].filter(Boolean).join(", ")}
                    </span>
                    <DateState event={e} />
                    <ArrowUpRight size={15} />
                  </button>
                ))
              ) : (
                <p>No events listed for this day.</p>
              )}
            </div>
          </>
        )}
      </dialog>
      <dialog
        ref={methodDialog}
        className="ev-dialog ev-method"
        aria-labelledby="ev-method-title"
        onCancel={() => setMethod(false)}
      >
        <div className="ev-dialog-top">
          <span className="ev-eyebrow">A LITTLE CONTEXT</span>
          <button
            type="button"
            aria-label="Close methodology"
            onClick={() => setMethod(false)}
          >
            <X size={19} />
          </button>
        </div>
        <h2 id="ev-method-title">An index, not a verdict.</h2>
        <p>
          Relevance depends on your interests. The reach index helps you
          discover events with a recorded audience; it does not measure
          programme quality, credibility or the value of attending.
        </p>
        <h3>What goes into the number?</h3>
        <p>
          Four possible signals: event or series LinkedIn followers (weight 50),
          previous attendance (30), exhibitors (10) and speakers (10). Each uses
          a logarithmic scale, capped at 1 million followers, 200,000 attendees,
          10,000 exhibitors or 5,000 speakers. We average only the signals
          available, using those weights.
        </p>
        <p>
          A score with 1/4 signals is partial and less informative than one with
          4/4. Missing values are never presented as zero. Organisation and
          global community followers are displayed for context and excluded from
          the index. Series counts describe the whole series, not an individual
          city edition.
        </p>
        <h3>Where the data comes from</h3>
        <p>
          The supplied workbook contains 2,576 events and 137 separately listed
          entries needing verification, plus public metadata retained from the
          earlier 3C Trix catalogue. {fullNumber(measured)} LinkedIn counts were
          recorded on 9 December 2026. Other metrics link to their official
          sources and show the edition, date and qualifications.
        </p>
        <p>
          The map uses{" "}
          <External href="https://www.geonames.org/">GeoNames</External> city
          centres (CC BY 4.0) and{" "}
          <External href="https://www.naturalearthdata.com/">
            Natural Earth
          </External>{" "}
          country reference points (public domain). Pins are approximate, never
          venue coordinates. Events without an established location remain in
          the catalogue. Category totals overlap because an event can cover more
          than one field.
        </p>
        <p>
          Dates and followers are a dated snapshot, not a live feed.
          Provisional, unverified and unannounced dates remain labelled.
          Official-source verification recorded in the workbook is attributed to
          the workbook; it has not been independently repeated for every record.
        </p>
        <button
          type="button"
          className="ev-primary"
          onClick={() => setMethod(false)}
        >
          Back to exploring <ArrowRight size={15} />
        </button>
      </dialog>
    </div>
  );
}
