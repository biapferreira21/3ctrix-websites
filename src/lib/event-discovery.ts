import {
  categories,
  coherentFilters,
  filterEvents,
  initialEventFilters,
  normalize,
  pageFromQuery,
  sortEvents,
  todayISO,
  eventPath,
  type DirectoryEvent,
} from "./events.ts";
import {
  compareEventPicks,
  visiblePick,
  hasActiveEventCode,
} from "./event-offers.ts";
export const DISCOVERY_SITE = "https://3ctrix.com";
export const DISCOVERY_PAGE_SIZE = 30;
export const directoryViews = [
  "ranking",
  "map",
  "calendar",
  "categories",
  "picks",
] as const;
export type DirectoryView = (typeof directoryViews)[number];
export function directoryState(p: URLSearchParams) {
  const view = p.get("view") || "ranking",
    sort = p.get("sort") || "reach";
  return {
    view: (directoryViews.includes(view as DirectoryView)
      ? view
      : "ranking") as DirectoryView,
    sort: ["reach", "attendance", "date", "name"].includes(sort)
      ? sort
      : "reach",
    page: pageFromQuery(p.get("page")),
    filters: coherentFilters({
      ...initialEventFilters,
      search: p.get("q") || "",
      category: p.get("category") || "",
      country: p.get("country") || "",
      period: p.get("period") ?? "upcoming",
      format: p.get("format") || "",
      region: p.get("region") || "",
      verification: p.get("verification") || "",
      confirmed: p.get("confirmed") === "1",
    }),
  };
}
export function queryParams(
  input: Record<string, string | string[] | undefined>,
) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(input))
    if (typeof v === "string") p.set(k, v);
  return p;
}
export function discoveryPageURL(
  path: string,
  page: number,
  params = new URLSearchParams(),
) {
  const p = new URLSearchParams(params);
  if (page > 0) p.set("page", String(page + 1));
  else p.delete("page");
  return path + (p.size ? "?" + p : "");
}
export function indexableDirectoryQuery(p: URLSearchParams) {
  return [...p.keys()].every((k) => k === "page");
}
export function discoverySelection(
  events: DirectoryEvent[],
  p: URLSearchParams,
  today = todayISO(),
) {
  const state = directoryState(p);
  const matching =
    state.view === "picks"
      ? events.filter((e) => visiblePick(e, today)).sort(compareEventPicks)
      : sortEvents(
          filterEvents(events, state.filters, today),
          state.sort,
          today,
        );
  return {
    state,
    total: matching.length,
    items:
      state.view === "picks"
        ? matching
        : matching.slice(
            state.page * DISCOVERY_PAGE_SIZE,
            (state.page + 1) * DISCOVERY_PAGE_SIZE,
          ),
  };
}
export function eventListSchema(
  items: Pick<DirectoryEvent, "name" | "slug" | "id">[],
  pageURL: string,
  title: string,
  offset = 0,
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": pageURL + "#collection",
    url: pageURL,
    name: title,
    inLanguage: "en",
    isAccessibleForFree: true,
    publisher: {
      "@type": "Organization",
      name: "3C Trix Studio",
      url: DISCOVERY_SITE,
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((e, i) => ({
        "@type": "ListItem",
        position: offset + i + 1,
        name: e.name,
        url: DISCOVERY_SITE + eventPath(e),
      })),
    },
  };
}
export function publicEventRecord(e: DirectoryEvent, today = todayISO()) {
  return {
    id: e.id,
    name: e.name,
    url: DISCOVERY_SITE + eventPath(e),
    description: e.description,
    categories: e.topics,
    kind: e.kind,
    format: e.format,
    startDate: e.start || null,
    endDate: e.end || e.start || null,
    dateStatus: e.dateStatus,
    startsAt: e.details?.startsAt || null,
    endsAt: e.details?.endsAt || null,
    timeZone: e.timeZone || null,
    city: e.city || null,
    country: e.country || null,
    countryCode: e.countryCode || null,
    locationPrecision: e.precision,
    venue: e.details?.venueName || null,
    address: e.details?.venueAddress || null,
    officialUrl: e.website || null,
    ticketsUrl: e.details?.ticketURL || e.editorial?.ticketURL || null,
    programmeUrl: e.details?.agendaURL || null,
    speakersUrl: e.details?.speakersURL || null,
    updatedAt: e.updatedAt,
    sourceCheckedAt: e.verifiedAt || null,
    reviewStatus: e.reviewStatus,
    ...(e.details?.priceFrom &&
    (!e.details.priceFrom.validUntil || e.details.priceFrom.validUntil >= today)
      ? { priceFrom: e.details.priceFrom }
      : {}),
    ...(hasActiveEventCode(e, today)
      ? {
          offer: {
            code: e.editorial!.code,
            benefit: e.editorial!.benefit,
            url: e.editorial!.ticketURL,
            validUntil: e.editorial!.expiresOn || null,
          },
        }
      : {}),
  };
}
function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function eventFeed(
  events: DirectoryEvent[],
  p: URLSearchParams,
  updatedAt: string,
  today = todayISO(),
) {
  const integer = (name: string, fallback: number, max: number) => {
    const s = p.get(name);
    if (s === null) return fallback;
    if (!/^\d+$/.test(s) || Number(s) < 1 || Number(s) > max)
      throw Error(`Invalid ${name}.`);
    return Number(s);
  };
  const page = integer("page", 1, 10000),
    limit = integer("limit", 50, 100),
    q = p.get("q") || "",
    category = p.get("category") || "",
    country = (p.get("country") || "").toUpperCase(),
    city = p.get("city") || "",
    from = p.get("from") || "",
    to = p.get("to") || "";
  if (
    q.length > 200 ||
    city.length > 120 ||
    (category &&
      !categories.includes(category as (typeof categories)[number])) ||
    (country && !/^[A-Z]{2}$/.test(country)) ||
    (from && !validDate(from)) ||
    (to && !validDate(to)) ||
    (from && to && from > to)
  )
    throw Error("Check the search, category, country or date range.");
  const dates = p.get("dates") || "upcoming";
  if (!["upcoming", "confirmed", "tba", "all"].includes(dates))
    throw Error("Invalid dates filter.");
  const formats: Record<string, string> = {
    "in-person": "In person",
    online: "Online",
    hybrid: "Hybrid",
  };
  const format = p.get("format") || "";
  if (format && !formats[format]) throw Error("Invalid format.");
  let matches = filterEvents(
    events,
    {
      ...initialEventFilters,
      search: q,
      category,
      country,
      period: dates === "all" ? "" : dates === "tba" ? "tba" : "upcoming",
      confirmed: dates === "confirmed",
      format: formats[format] || "",
    },
    today,
  );
  matches = matches
    .filter(
      (e) =>
        (!city || normalize(e.city) === normalize(city)) &&
        (!from || (e.start && (e.end || e.start) >= from)) &&
        (!to || (e.start && e.start <= to)),
    )
    .sort(
      (a, b) =>
        (a.start || "9999").localeCompare(b.start || "9999") ||
        a.name.localeCompare(b.name),
    );
  const url = (n: number) => {
    const next = new URLSearchParams(p);
    next.set("page", String(n));
    next.set("limit", String(limit));
    return DISCOVERY_SITE + "/events/feed.json?" + next;
  };
  return {
    schemaVersion: "1.0",
    name: "3C Trix Events Atlas",
    updatedAt,
    asOf: today,
    total: matches.length,
    page,
    limit,
    next: page * limit < matches.length ? url(page + 1) : null,
    previous: page > 1 ? url(page - 1) : null,
    documentation: DISCOVERY_SITE + "/events/guide",
    events: matches
      .slice((page - 1) * limit, page * limit)
      .map((e) => publicEventRecord(e, today)),
  };
}
