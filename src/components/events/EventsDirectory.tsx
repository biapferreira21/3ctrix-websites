"use client";
import { EventAccountControls } from "./EventAccount";
import { EventPicks, EventLogo } from "./EventPicks";
import { EventCodes } from "./EventCodes";
import { directoryState } from "@/lib/event-discovery";
import { EventShare } from "./EventShare";
import { EventInstall } from "./EventInstall";
import { EventDiscoveryTools } from "./EventDiscoveryTools";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EventsNewsletter } from "./EventsNewsletter";
import { EventDetailPage } from "./EventDetailPage";
import { useEventRatings } from "./useEventRatings";
import { withEventRatings } from "@/lib/event-ratings";
import { WeeklyAgenda } from "./WeeklyAgenda";
import { trackEventAction } from "@/lib/events-tracking";
import { trackSiteAction } from "@/lib/site-analytics.client";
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
  Layers3,
  ListFilter,
  MapPin,
  Search,
  Trophy,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import {
  categories,
  categoryColors,
  dateLabel,
  filterEvents,
  metricNames,
  monthDays,
  onDay,
  reach,
  safeURL,
  sortEvents,
  todayISO,
  type DirectoryEvent,
  type EventFilters,
  coherentFilters,
  dateBucket,
  dateCounts,
  ongoing,
  eventCount,
  pageFromQuery,
  initialEventFilters,
  audienceSignal,
  eventPath,
} from "@/lib/events";

const EventGlobe = dynamic(() => import("./EventGlobe"), {
  ssr: false,
  loading: () => (
    <div className="ev-globe-loading">Bringing the world into view…</div>
  ),
});
const views = [
  { id: "ranking", label: "Ranking", icon: Trophy },
  { id: "map", label: "Map", icon: Globe2 },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "categories", label: "Categories", icon: Layers3 },
  { id: "picks", label: "3C Trix picks", icon: Sparkles },
] as const;
type View = (typeof views)[number]["id"];
const initialFilters = initialEventFilters;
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
      {!event.start
        ? "To be announced"
        : event.dateStatus === "unverified"
          ? "Needs verification"
          : "Provisional dates"}
    </span>
  );
}
function Reach({ event }: { event: DirectoryEvent }) {
  const r = reach(event);
  return (
    <span
      className="ev-reach"
      title="Event index out of 100: recorded reach and recent community ratings."
    >
      <b>{r.score}</b>
      <span className="ev-reach-track">
        <i style={{ width: r.score + "%" }} />
      </span>
      <small>
        {event.rating?.count
          ? event.rating.count +
            (event.rating.count === 1 ? " rating" : " ratings")
          : r.signals === 0
            ? "No data"
            : r.signals < 2
              ? "Limited data"
              : "Recorded data"}
      </small>
    </span>
  );
}

export function EventsDirectory({
  metadataSnapshot,
  initialContent,
  initialState,
  initialStats,
}: {
  initialContent?: React.ReactNode;
  initialState?: ReturnType<typeof directoryState>;
  initialStats?: {
    matching: number;
    total: number;
    categories: Record<string, number>;
  };
  metadataSnapshot: {
    snapshotAt: string;
    updatedAt: string;
    total: number;
    sourceRecords: number;
    origins: Record<string, number>;
    measured: number;
    sha256: string;
  };
}) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(metadataSnapshot);
  const [countryQuery, setCountryQuery] = useState("");
  const [catalogueData, setData] = useState<DirectoryEvent[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0);
  const summaries = useEventRatings();
  const initialVisible = !!initialContent && (loading || !!error);
  const data = useMemo(
    () => withEventRatings(catalogueData, summaries),
    [catalogueData, summaries],
  );
  const viewsNav = useRef<HTMLElement>(null);
  const mapPanel = useRef<HTMLDivElement>(null);
  const [surprise, setSurprise] = useState<DirectoryEvent | null>(null);
  const [view, setView] = useState<View>(initialState?.view || "ranking"),
    [filters, setFilters] = useState(initialState?.filters || initialFilters),
    [sort, setSort] = useState(initialState?.sort || "reach"),
    [page, setPage] = useState(initialState?.page || 0),
    [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    const nav = viewsNav.current,
      item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
    const n = nav.getBoundingClientRect(),
      r = item.getBoundingClientRect();
    if (r.left < n.left) nav.scrollLeft += r.left - n.left - 8;
    else if (r.right > n.right) nav.scrollLeft += r.right - n.right + 8;
  }, [view]);
  const [selected, setSelected] = useState<string | null>(null),
    [today, setToday] = useState(todayISO()),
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
    () =>
      data.find(
        (e) => e.id === selected || e.aliasIds?.includes(selected || ""),
      ),
    [data, selected],
  );
  const [mapLimit, setMapLimit] = useState(60);
  useEffect(() => {
    const read = () => {
      const p = new URLSearchParams(location.search);
      const v = p.get("view");
      if (views.some((x) => x.id === v)) setView(v as View);
      setFilters(
        coherentFilters({
          ...initialFilters,
          search: p.get("q") || "",
          category: p.get("category") || "",
          country: p.get("country") || "",
          period: p.get("period") ?? "upcoming",
          format: p.get("format") || "",
          region: p.get("region") || "",
          verification: p.get("verification") || "",
          confirmed: p.get("confirmed") === "1",
        }),
      );
      setPage(pageFromQuery(p.get("page")));
      setSelected(p.get("event"));
      const requestedSort = p.get("sort") || "reach";
      setSort(
        ["reach", "attendance", "date", "name"].includes(requestedSort)
          ? requestedSort
          : "reach",
      );
    };
    read();
    setUrlReady(true);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  useEffect(() => {
    if (!urlReady || loading) return;
    const p = new URLSearchParams();
    if (view !== "ranking") p.set("view", view);
    if (filters.search) p.set("q", filters.search);
    if (filters.category) p.set("category", filters.category);
    if (filters.country) p.set("country", filters.country);
    if (filters.period !== "upcoming") p.set("period", filters.period);
    if (filters.format) p.set("format", filters.format);
    if (filters.region) p.set("region", filters.region);
    if (filters.verification) p.set("verification", filters.verification);
    if (filters.confirmed) p.set("confirmed", "1");
    if (sort !== "reach") p.set("sort", sort);
    if (selected) p.set("event", selected);
    if (page > 0) p.set("page", String(page + 1));
    history.replaceState(null, "", location.pathname + (p.size ? "?" + p : ""));
  }, [urlReady, loading, view, filters, sort, selected, page]);
  useEffect(() => {
    const timer = setInterval(() => setToday(todayISO()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch("/api/events/catalogue", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((result) => {
        setData(result.events);
        setSnapshot(result.metadata);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name !== "AbortError") {
          setError(
            initialContent
              ? "Live updates are temporarily unavailable. Showing the loaded listings."
              : "The catalogue could not be loaded. Please try again.",
          );
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    setPlace(null);
    setDay(null);
    setSurprise(null);
  }, [filters, sort]);
  useEffect(() => {
    if (!surprise) return;
    const frame = requestAnimationFrame(() =>
      mapPanel.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [surprise]);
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
  const openEvent = useCallback(
    (id: string) => {
      const entry = data.find((e) => e.id === id);
      if (entry) router.push(eventPath(entry));
    },
    [data, router],
  );
  useEffect(() => {
    if (event && event.slug) router.replace(eventPath(event));
  }, [event, router]);
  const closeEvent = () => {
    setSelected(null);
    requestAnimationFrame(() => opener.current?.focus());
  };
  const patch = (key: keyof EventFilters, value: string | boolean) => {
    if (key !== "search")
      trackSiteAction("filter", { key, value: String(value) });
    setPage(0);
    setFilters((f) =>
      coherentFilters({
        ...f,
        [key]: value,
        ...(key === "confirmed" &&
        value === true &&
        ["tba", "provisional", "unverified"].includes(f.period)
          ? { period: "upcoming" }
          : {}),
      }),
    );
  };
  const resetFilters = () => {
    setPage(0);
    setFilters(initialFilters);
  };
  const filtered = useMemo(
      () => filterEvents(data, filters, today),
      [data, filters, today],
    ),
    sorted = useMemo(
      () => sortEvents(filtered, sort, today),
      [filtered, sort, today],
    );
  const baseEvents = useMemo(
    () => filterEvents(data, initialFilters, today),
    [data, today],
  );
  const coverage = dateCounts(
    filterEvents(
      data,
      {
        ...filters,
        period:
          filters.period === ""
            ? ""
            : /^\d{4}-\d{2}$/.test(filters.period)
              ? filters.period
              : "upcoming",
        confirmed: false,
      },
      today,
    ),
  );
  useEffect(() => {
    if (!loading)
      setPage((p) =>
        Math.min(p, Math.max(0, Math.ceil(filtered.length / 30) - 1)),
      );
  }, [loading, filtered.length]);
  useEffect(() => {
    if (loading || error || !urlReady || filters.search.trim().length < 2)
      return;
    const timer = setTimeout(() => {
      trackSiteAction("search", {
        query: filters.search,
        results: filtered.length,
      });
      if (!filtered.length)
        trackEventAction("search_empty", "", filters.search);
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, error, filtered.length, filters.search, urlReady]);
  useEffect(() => {
    if (urlReady) trackSiteAction("view", { value: view });
  }, [view, urlReady]);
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
            .filter(
              (e) =>
                e.countryCode &&
                (!filters.region || e.region === filters.region),
            )
            .map((e) => [e.countryCode, e.country]),
        ).entries(),
      ].sort((a, b) => a[1].localeCompare(b[1])),
    [data, filters.region],
  );
  const periods = useMemo(
    () =>
      [
        ...new Set(data.flatMap((e) => (e.start ? [e.start.slice(0, 7)] : []))),
      ].sort(),
    [data],
  );
  const count = (name: string) =>
    baseEvents.filter((e) => e.topics.includes(name)).length;
  const activeFilters = !!(
    filters.region ||
    filters.verification ||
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
    <a
      href={eventPath(e)}
      className="ev-row"
      key={e.id}
      onClick={(ev) => {
        if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey && ev.button === 0) {
          ev.preventDefault();
          openEvent(e.id);
        }
      }}
    >
      {index !== undefined && (
        <span className="ev-rank">{String(index + 1).padStart(2, "0")}</span>
      )}
      <span
        className={e.logoURL ? "ev-event-cell ev-has-logo" : "ev-event-cell"}
      >
        <EventLogo event={e} />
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
        {ongoing(e, today) && (
          <small className="ev-ongoing">
            In progress · ends {dateLabel({ start: e.end, end: e.end })}
          </small>
        )}
      </span>
      <span className="ev-table-audience">
        {(() => {
          const metric = sort === "attendance" ? audienceSignal(e) : undefined;
          return metric ? (
            <>
              <b>{fullNumber(metric.value)}</b>
              <small>
                {metricNames[metric.type]}
                {metric.scope === "series" ? " · shared series" : ""}
              </small>
            </>
          ) : sort === "attendance" ? (
            <span className="ev-unmeasured">Not recorded</span>
          ) : (
            <span className="ev-unmeasured">
              <>
                <b>{reach(e).signals}/4</b>
                <small>Recorded signals</small>
              </>
            </span>
          );
        })()}
      </span>
      <Reach event={e} />
      <ArrowUpRight size={15} className="ev-row-arrow" aria-hidden />
    </a>
  );
  return (
    <div className={"events-app ev-view-" + view}>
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
        <EventAccountControls />
        <EventShare url="https://3ctrix.com/events" label="Share Atlas" />
        <Link href="/" className="ev-studio-link">
          Back to the studio <ArrowUpRight size={14} />
        </Link>
      </header>
      <aside className="ev-sidebar">
        <div className="ev-nav-label">DISCOVER</div>
        <nav aria-label="Event views" ref={viewsNav}>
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
              <span>
                {initialVisible
                  ? (initialStats?.categories[c] ?? "—")
                  : loading
                    ? "—"
                    : count(c)}
              </span>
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
        <section className="ev-hero ev-hero-playful">
          <div className="ev-hero-orbits" aria-hidden>
            <i />
            <i />
            <i />
          </div>
          <div>
            <div className="ev-eyebrow">
              <span /> {view === "picks" ? "FROM 3C TRIX" : "THE EVENTS INDEX"}
            </div>
            <h1>
              <span className="ev-hero-heading-full">
                Find your next <em>big idea.</em>
              </span>
              <span className="ev-compact-heading">
                {view === "picks"
                  ? "3C Trix picks"
                  : view === "map"
                    ? "Explore the world"
                    : view === "calendar"
                      ? "Plan your week"
                      : "Explore by topic"}
              </span>
            </h1>
            <p>
              Discover AI, crypto and technology events.
              <br className="ev-desktop-break" /> Compare dates. Save your
              favourites. Plan together.
            </p>
          </div>
          <div className="ev-hero-stat ev-pastel-stat">
            <b>
              {initialVisible && initialStats
                ? fullNumber(initialStats.matching)
                : loading
                  ? "…"
                  : fullNumber(filtered.length)}
            </b>
            <span>
              {activeFilters ? "matching events" : "upcoming & dates TBA"}
            </span>
            <small className="ev-snapshot">
              <span>
                Snapshot{" "}
                {dateLabel({
                  start: snapshot.snapshotAt,
                  end: snapshot.snapshotAt,
                })}
              </span>
              <span>
                Updated{" "}
                {dateLabel({
                  start: snapshot.updatedAt,
                  end: snapshot.updatedAt,
                })}
              </span>
            </small>
            {(!loading || initialStats) && (
              <small className="ev-catalogue-total">
                {fullNumber(initialVisible ? initialStats!.total : data.length)}{" "}
                unique{" "}
                {(initialVisible ? initialStats!.total : data.length) === 1
                  ? "event"
                  : "events"}{" "}
                in the full catalogue · includes past events
              </small>
            )}
            <div>
              <span>7 fields</span>
              <i /> <span>Worldwide</span>
            </div>
          </div>
        </section>
        {view === "ranking" && (
          <div className="ev-discovery-shortcuts">
            <button
              className="lilac"
              type="button"
              onClick={() => setView("map")}
            >
              <Globe2 size={18} />
              <span>Explore the map</span>
              <ArrowUpRight size={14} />
            </button>
            <button
              className="mint"
              type="button"
              onClick={() => setView("calendar")}
            >
              <CalendarDays size={18} />
              <span>Make time for it</span>
              <ArrowUpRight size={14} />
            </button>
            <Link className="gold" href="/events/plans">
              <Users size={18} />
              <span>Plan with friends</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        )}
        {view === "picks" ? (
          initialVisible && initialContent ? (
            initialContent
          ) : (
            <EventPicks
              events={baseEvents}
              loading={loading && !initialContent}
              error={error}
              onRetry={() => setAttempt((n) => n + 1)}
            />
          )
        ) : (
          <>
            {view === "ranking" && !loading && !error && (
              <EventCodes events={baseEvents} />
            )}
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
                <div className="ev-country-control">
                  <label htmlFor="ev-country">Country</label>
                  <input
                    type="search"
                    aria-label="Search countries"
                    placeholder="Find a country…"
                    value={countryQuery}
                    onChange={(e) => setCountryQuery(e.target.value)}
                  />
                  <select
                    id="ev-country"
                    aria-label="Country"
                    value={filters.country}
                    onChange={(e) => patch("country", e.target.value)}
                  >
                    <option value="">Everywhere</option>
                    {countries
                      .filter(
                        ([code, name]) =>
                          code === filters.country ||
                          name
                            .toLowerCase()
                            .includes(countryQuery.toLowerCase()),
                      )
                      .map(([code, name]) => (
                        <option value={code} key={code}>
                          {name}
                        </option>
                      ))}
                  </select>
                </div>
                <label>
                  Region
                  <select
                    aria-label="Region"
                    value={filters.region || ""}
                    onChange={(e) => {
                      patch("region", e.target.value);
                      patch("country", "");
                      setCountryQuery("");
                    }}
                  >
                    <option value="">All regions</option>
                    {[
                      "Europe",
                      "Americas",
                      "Asia",
                      "Africa",
                      "Middle East",
                      "Oceania",
                    ].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Listing review
                  <select
                    aria-label="Listing review"
                    value={filters.verification || ""}
                    onChange={(e) => patch("verification", e.target.value)}
                  >
                    <option value="">All listings</option>
                    <option value="reviewed">Source-checked listings</option>
                    <option value="needs-review">Awaiting source review</option>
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
                    <option value="provisional">Provisional dates</option>
                    <option value="unverified">Dates not verified</option>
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
                    disabled={["tba", "provisional", "unverified"].includes(
                      filters.period,
                    )}
                    onChange={(e) => patch("confirmed", e.target.checked)}
                  />
                  Confirmed dates only
                  {["tba", "provisional", "unverified"].includes(
                    filters.period,
                  ) && <small>Unavailable for this date-state filter.</small>}
                </label>
                {!loading && !error && (
                  <div className="ev-date-coverage" aria-label="Date coverage">
                    <span>Date coverage:</span>
                    {(
                      ["confirmed", "provisional", "unverified", "tba"] as const
                    ).map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => {
                          if (s === "confirmed") {
                            patch("period", "upcoming");
                            patch("confirmed", true);
                          } else patch("period", s);
                        }}
                      >
                        {fullNumber(coverage[s])}{" "}
                        {
                          {
                            confirmed: "confirmed",
                            provisional: "provisional",
                            unverified: "unverified",
                            tba: "dates TBA",
                          }[s]
                        }
                      </button>
                    ))}
                  </div>
                )}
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
                  onClick={() =>
                    patch("category", filters.category === c ? "" : c)
                  }
                >
                  <Category name={c} />
                </button>
              ))}
            </div>
            {loading ? (
              initialContent || (
                <div className="ev-loading" role="status">
                  Loading the events index…
                  <div />
                  <div />
                  <div />
                </div>
              )
            ) : error ? (
              <>
                {initialContent}
                <div className="ev-empty" role="alert">
                  <p>{error}</p>
                  <button
                    type="button"
                    onClick={() => setAttempt((n) => n + 1)}
                  >
                    Try again
                  </button>
                </div>
              </>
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
                  <span aria-live="polite">{eventCount(filtered.length)}</span>
                  {activeFilters && (
                    <button
                      type="button"
                      className="ev-clear"
                      onClick={() => resetFilters()}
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
                        onChange={(e) => {
                          setPage(0);
                          setSort(e.target.value);
                          trackSiteAction("sort", { value: e.target.value });
                        }}
                      >
                        <option value="reach">Event index</option>
                        <option value="attendance">Previous attendance</option>
                        <option value="date">Next date</option>
                        <option value="name">A–Z</option>
                      </select>
                    </label>
                  )}
                </div>
                <div ref={mapPanel} className="ev-explore-area">
                  <EventDiscoveryTools
                    events={filtered}
                    allEvents={data}
                    surprise={surprise}
                    today={today}
                    onSurprise={(event) => {
                      setPlace(null);
                      setView("map");
                      setSurprise(event);
                    }}
                  />
                </div>
                {!filtered.length ? (
                  <div className="ev-empty">
                    <Search size={25} />
                    <h3>No events found, yet.</h3>
                    <p>Try a different idea, city or filter.</p>
                    <button type="button" onClick={() => resetFilters()}>
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <>
                    {view === "ranking" && (
                      <>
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
                            <span>
                              {sort === "attendance"
                                ? "Previous attendance"
                                : "Data coverage"}
                            </span>
                            <span>Event index</span>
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
                            focusEvent={surprise}
                          />
                          <div className="ev-map-caption">
                            <span>
                              <i />
                              {fullNumber(
                                filtered.filter((e) => e.coordinates).length,
                              )}{" "}
                              mapped{" "}
                              {filtered.filter((e) => e.coordinates).length ===
                              1
                                ? "event"
                                : "events"}
                            </span>
                            <p>
                              Drag to explore · scroll or pinch to zoom · click
                              a location
                            </p>
                          </div>
                        </div>
                        <div className="ev-map-list-heading">
                          <h3>{place || "Explore a place"}</h3>
                          {place ? (
                            <button
                              type="button"
                              onClick={() => setPlace(null)}
                            >
                              Show all locations <X size={13} />
                            </button>
                          ) : (
                            <span>
                              City pins are approximate. Country reference
                              points are labelled.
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
                          {eventCount(
                            filtered.filter((e) => !e.coordinates).length,
                          )}{" "}
                          without mapped coordinates · available in the ranking
                          and calendar.
                        </p>
                      </>
                    )}
                    {view === "calendar" && (
                      <>
                        <WeeklyAgenda
                          key={month}
                          events={filtered}
                          month={month}
                        />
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
                          {[
                            "Mon",
                            "Tue",
                            "Wed",
                            "Thu",
                            "Fri",
                            "Sat",
                            "Sun",
                          ].map((d) => (
                            <div className="ev-weekday" key={d}>
                              {d}
                            </div>
                          ))}
                          {monthDays(month).map((date) => {
                            const events = onDay(filtered, date);
                            return (
                              <div
                                className={
                                  "ev-day" +
                                  (date.slice(0, 7) !== month
                                    ? " outside"
                                    : "") +
                                  (day === date ? " selected" : "") +
                                  (date === todayISO() ? " today" : "")
                                }
                                key={date}
                              >
                                <button
                                  type="button"
                                  className="ev-day-number"
                                  aria-label={`${date}, ${eventCount(events.length)}`}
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
                          dates need verification. Multi-day events appear on
                          every day.
                        </div>
                        <div className="ev-calendar-undated">
                          <h3>Still on the horizon</h3>
                          <p>
                            {eventCount(
                              filtered.filter((e) => !e.start).length,
                            )}{" "}
                            {filtered.filter((e) => !e.start).length === 1
                              ? "has"
                              : "have"}{" "}
                            dates to be announced.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              patch("period", "tba");
                              setView("ranking");
                            }}
                          >
                            Explore events with dates TBA{" "}
                            <ArrowRight size={15} />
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
                              "date",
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
                                  <span>{eventCount(items.length)}</span>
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
                                      {e.start
                                        ? e.start.slice(0, 7)
                                        : "Dates TBA"}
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
          </>
        )}
        <EventsNewsletter />
        <footer className="ev-footer">
          <EventInstall />
          <span>3C Trix / Curiosity, connected.</span>
          <button type="button" onClick={() => setMethod(true)}>
            Sources & methodology
          </button>
          <Link href="/events/browse">Browse events</Link>
          <Link href="/events/ai-usa">AI in the USA</Link>
          <Link href="/events/ai-europe">AI in Europe</Link>
          <Link href="/events/guide">For agents & feeds</Link>
          <span>
            Catalogue updated ·{" "}
            {dateLabel({
              start: snapshot.updatedAt,
              end: snapshot.updatedAt,
            })}
          </span>
        </footer>
        <noscript>
          <p>
            Browse the event links above or{" "}
            <a href="/events/browse">browse by topic, city and month</a>. The
            map and interactive filters need JavaScript.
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
              <span className="ev-eyebrow">EVENT DETAILS</span>
              <button
                type="button"
                aria-label="Close event"
                onClick={closeEvent}
              >
                <X size={19} />
              </button>
            </div>
            <div id="ev-detail-title" className="sr-only">
              {event.name}
            </div>
            <EventDetailPage key={event.id} event={event} asOf={today} />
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
              {eventCount(onDay(filtered, day).length)} · select any event to
              explore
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
          Every event has an index from 0 to 100 to help you explore the
          directory. It combines recorded reach with community experience and
          does not predict attendance.
        </p>
        <h3>What goes into the number?</h3>
        <p>
          The index combines recorded event or series social reach (up to 50
          points), historical attendance (30), exhibitors (10) and speakers
          (10). Social follower counts are retained internally and are not
          published on this website.
        </p>
        <p>
          Each input uses a logarithmic scale. Missing inputs add no points, so
          an event with only one input cannot receive a near-perfect score. A
          score of 0 means no comparable evidence is available; it does not mean
          the event has no audience. Data coverage is shown separately.
        </p>
        <p>
          Organisation and global community audience is excluded. Shared series
          audience contributes once, on the next dated edition. The default
          order puts dated events first, then sorts by index and uses the next
          date to break ties.
        </p>
        <h3>Community experience</h3>
        <p>
          People rate venue, speakers, networking, exhibitors, programme,
          organisation, value and learning takeaways from 0 to 10. At least
          three areas are required; skipped areas are not zeroes. Annual
          editions in the same city share feedback. Different cities keep
          separate ratings.
        </p>
        <p>
          Each review is weighted by its completed criteria and time since it
          was saved: 1 / (1 + 0.5 × years). The community average is smoothed
          with five 6/10 prior reviews. Its index weight is 60% × n / (n + 20),
          where n is the effective review count. More recent, complete feedback
          gradually increases its influence. Without ratings, the original reach
          index applies.
        </p>
        <p>
          A confirmed email account is required. Each account can save one
          review per local event series and change or remove it. Attendance is
          self-reported. Personal contact details are private. Request limits
          discourage bulk submissions.
        </p>
        <h3>How to use the directory</h3>
        <p>
          Browse {fullNumber(data.length)} event editions by topic, place or
          date. The totals always follow your filters. The default view shows
          upcoming and ongoing events, plus those awaiting dates. Past editions
          stay accessible through their own pages.
        </p>
        <p>
          Source-checked listings and entries awaiting review are clearly
          separated. Date status is separate: confirmed, provisional, unverified
          or not yet announced. Follow each event’s official links for current
          programme and booking conditions.
        </p>
        <p>
          Events can cover several topics, so category totals overlap. Every
          edition keeps its own index, date status and official links.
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
          Check dates with the organiser before booking travel. Every event page
          includes its latest recorded update and links to available official
          information. The directory is curated and maintained by 3C Trix.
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
