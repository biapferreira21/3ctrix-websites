import { calculateEventIndex, eligibleIndexMetrics } from "./event-index.mjs";
import { communityIndex, type RatingSummary } from "./event-ratings.ts";
export type EventMetric = {
  type: "linkedin" | "attendance" | "exhibitors" | "speakers";
  value: number;
  source: string;
  label: string;
  asOf: string;
  scope: "event" | "series" | "organizer";
  edition?: string;
  qualification?: string;
};
export type DirectoryEvent = {
  id: string;
  name: string;
  fullName: string;
  category: string;
  topics: string[];
  kind: string;
  format: string;
  country: string;
  countryCode: string;
  city: string;
  coordinates: [number, number] | null;
  precision: "city" | "country" | "unlocated";
  start: string;
  end: string;
  dateStatus: "confirmed" | "provisional" | "unverified" | "tba";
  dateNote: string;
  notes: string;
  website: string;
  linkStatus: string;
  linkedin: string;
  followers?: number | null;
  reachIndex?: { score: number; signals: number; version: 2 };
  rating?: RatingSummary;
  pageName: string;
  socials: Record<string, string>;
  source: string;
  alsoListed: string;
  verifiedAt: string;
  origin: string;
  description: string;
  descriptionSource?: string;
  audienceScope: "event" | "series" | "organizer";
  metrics: EventMetric[];
  slug?: string;
  updatedAt?: string;
  contentVersion?: number;
  logoURL?: string;
  postURL?: string;
  editorial?: {
    enabled: boolean;
    ambassador: boolean;
    note: string;
    code: string;
    benefit: string;
    ticketURL: string;
    postURL: string;
    expiresOn: string;
    order: number;
  };
  region?: string;
  reviewStatus?: "reviewed" | "needs-review";
  sharedSeriesWith?: string;
  aliases?: string[];
  aliasIds?: string[];
  timeZone?: string;
  timeZoneSource?: string;
  detailsSources?: { url: string; asOf: string; method?: string }[];
  details?: {
    startsAt?: string;
    endsAt?: string;
    venueName?: string;
    venueAddress?: string;
    ticketURL?: string;
    ticketTypes?: string[];
    agendaURL?: string;
    speakersURL?: string;
    speakers?: string[];
    priceFrom?: {
      amount: number;
      currency: string;
      label: string;
      tax: string;
      asOf: string;
      validUntil?: string;
    };
    qualification?: string;
  };
};
export const categories = [
  "AI",
  "Crypto",
  "Tech",
  "Fintech",
  "Software",
  "Robotics",
  "Automation",
] as const;
export const categoryColors: Record<string, string> = {
  AI: "#8661a8",
  Crypto: "#b67b2f",
  Tech: "#5476a6",
  Fintech: "#38846b",
  Software: "#597ca0",
  Robotics: "#b36668",
  Automation: "#778340",
};
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const todayISO = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const safeURL = (s: string) => {
  try {
    const u = new URL(s);
    return ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
};
export const numberLabel = (n: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export function dateLabel(e: Pick<DirectoryEvent, "start" | "end">) {
  if (!e.start) return "Dates to be announced";
  const f = (s: string) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(s + "T12:00:00Z"));
  return e.end && e.end !== e.start
    ? `${f(e.start)} – ${f(e.end)}`
    : f(e.start);
}
export const metricNames: Record<EventMetric["type"], string> = {
  linkedin: "LinkedIn followers",
  attendance: "Previous attendance",
  exhibitors: "Previous exhibitors",
  speakers: "Previous speakers",
};
export function rankingMetrics(e: DirectoryEvent) {
  return eligibleIndexMetrics(e.metrics, !!e.sharedSeriesWith) as EventMetric[];
}
export function audienceSignal(e: DirectoryEvent) {
  return rankingMetrics(e).find((m) => m.type === "attendance");
}
export const eventPath = (e: Pick<DirectoryEvent, "id" | "slug">) =>
  e.slug ? "/events/" + e.slug : "/events?event=" + encodeURIComponent(e.id);
type IndexEvent = {
  reachIndex?: DirectoryEvent["reachIndex"];
  metrics?: EventMetric[];
  sharedSeriesWith?: string;
  rating?: RatingSummary;
};
export function reach(e: IndexEvent) {
  const base =
    e.reachIndex?.version === 2
      ? { score: e.reachIndex.score, signals: e.reachIndex.signals }
      : calculateEventIndex(
          eligibleIndexMetrics(e.metrics || [], !!e.sharedSeriesWith),
        );
  return { ...base, score: communityIndex(base.score, e.rating).score };
}
export function compareEventIndex(
  a: IndexEvent & Pick<DirectoryEvent, "name" | "start" | "end">,
  b: IndexEvent & Pick<DirectoryEvent, "name" | "start" | "end">,
  today = todayISO(),
) {
  return (
    Number(!a.start) - Number(!b.start) ||
    reach(b).score - reach(a).score ||
    (ongoing(a, today) ? today : a.start || "9999").localeCompare(
      ongoing(b, today) ? today : b.start || "9999",
    ) ||
    a.name.localeCompare(b.name)
  );
}
export type EventFilters = {
  search: string;
  category: string;
  country: string;
  period: string;
  confirmed: boolean;
  format: string;
  region?: string;
  verification?: string;
};
export const initialEventFilters: EventFilters = {
  search: "",
  category: "",
  country: "",
  period: "upcoming",
  confirmed: false,
  format: "",
  region: "",
  verification: "",
};
export function coherentFilters(f: EventFilters): EventFilters {
  return {
    ...f,
    confirmed: ["tba", "provisional", "unverified"].includes(f.period)
      ? false
      : f.confirmed,
  };
}
export function dateBucket(e: DirectoryEvent) {
  return !e.start
    ? "tba"
    : e.dateStatus === "confirmed"
      ? "confirmed"
      : e.dateStatus === "unverified"
        ? "unverified"
        : "provisional";
}
export function dateCounts(events: DirectoryEvent[]) {
  return events.reduce(
    (n, e) => {
      n[dateBucket(e)]++;
      return n;
    },
    { confirmed: 0, provisional: 0, unverified: 0, tba: 0 },
  );
}
export function ongoing(
  e: Pick<DirectoryEvent, "start" | "end">,
  today = todayISO(),
) {
  return !!e.start && e.start < today && (e.end || e.start) >= today;
}
export const eventCount = (count: number) =>
  `${new Intl.NumberFormat("en-GB").format(count)} ${count === 1 ? "event" : "events"}`;
export const pageFromQuery = (value: string | null) =>
  value && /^\d+$/.test(value) && Number(value) > 0
    ? Math.min(100000, Number(value)) - 1
    : 0;
export function filterEvents(
  events: DirectoryEvent[],
  f: EventFilters,
  today = todayISO(),
) {
  f = coherentFilters(f);
  const synonyms: Record<string, string> = {
    ia: "ai",
    lisboa: "lisbon",
    munique: "munich",
    munchen: "munich",
    londres: "london",
    amesterdao: "amsterdam",
    estocolmo: "stockholm",
    genebra: "geneva",
    varsovia: "warsaw",
    viena: "vienna",
    praga: "prague",
    atenas: "athens",
    pequim: "beijing",
    xangai: "shanghai",
    zurique: "zurich",
    hamburgo: "hamburg",
    bucareste: "bucharest",
    belgrado: "belgrade",
    roma: "rome",
  };
  const query =
    normalize(f.search.trim())
      .replace(/\bwebsummit\b/g, "web summit")
      .replace(/nova iorque/g, "new york")
      .replace(/cidade do cabo/g, "cape town")
      .replace(/cidade do mexico/g, "mexico city")
      .match(/[\p{L}\p{N}]+/gu)
      ?.map((w) => synonyms[w] || w) || [];
  return events.filter(
    (e) =>
      (!query.length ||
        (() => {
          const words =
            normalize(
              [
                e.name,
                e.fullName,
                e.city,
                e.country,
                ...e.topics,
                ...(e.aliases || []),
              ].join(" "),
            ).match(/[\p{L}\p{N}]+/gu) || [];
          return query.every((q) => words.some((w) => w.startsWith(q)));
        })()) &&
      (!f.category || e.topics.includes(f.category)) &&
      (!f.country || e.countryCode === f.country) &&
      (!f.region || e.region === f.region) &&
      (!f.verification || e.reviewStatus === f.verification) &&
      (!f.format || e.format === f.format) &&
      (!f.confirmed || dateBucket(e) === "confirmed") &&
      (!f.period ||
        (f.period === "upcoming"
          ? !e.start || (e.end || e.start) >= today
          : ["tba", "provisional", "unverified"].includes(f.period)
            ? dateBucket(e) === f.period &&
              (!e.start || (e.end || e.start) >= today)
            : e.start.slice(0, 7) <= f.period &&
              (e.end || e.start).slice(0, 7) >= f.period)),
  );
}
export function sortEvents(
  events: DirectoryEvent[],
  by: string,
  today = todayISO(),
) {
  if (!["date", "name", "attendance"].includes(by))
    return [...events].sort((a, b) => compareEventIndex(a, b, today));
  return [...events].sort(
    (a, b) =>
      (by === "date"
        ? (ongoing(a, today) ? today : a.start || "9999").localeCompare(
            ongoing(b, today) ? today : b.start || "9999",
          )
        : by === "attendance"
          ? (audienceSignal(b)?.value ?? -1) - (audienceSignal(a)?.value ?? -1)
          : 0) || a.name.localeCompare(b.name),
  );
}
export function monthDays(month: string) {
  const first = new Date(month + "-01T12:00:00Z"),
    offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(1 - offset + i);
    return d.toISOString().slice(0, 10);
  });
}
export const onDay = (events: DirectoryEvent[], day: string) =>
  events.filter((e) => e.start && e.start <= day && (e.end || e.start) >= day);
export function weekStart(date: string) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function shiftDay(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const inWeek = (events: DirectoryEvent[], start: string) =>
  sortEvents(
    events.filter(
      (e) =>
        e.start && e.start <= shiftDay(start, 6) && (e.end || e.start) >= start,
    ),
    "date",
  );
export function calendarLink(e: DirectoryEvent) {
  if (!e.start) return undefined;
  const end = new Date((e.end || e.start) + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + 1);
  let dates =
    e.start.replaceAll("-", "") +
    "/" +
    end.toISOString().slice(0, 10).replaceAll("-", "");
  const timed = e.details?.startsAt,
    timedEnd = e.details?.endsAt;
  if (timed && timedEnd) {
    const format = (s: string) =>
      /(?:[zZ]|[+-]\d\d:?\d\d)$/.test(s)
        ? new Date(s)
            .toISOString()
            .replace(/[-:]/g, "")
            .replace(/\.\d{3}Z$/, "Z")
        : s.replace(/[-:]/g, "").slice(0, 15).padEnd(15, "0");
    dates = format(timed) + "/" + format(timedEnd);
  }
  return (
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: e.name,
      dates,
      ...(timed && timedEnd && e.timeZone ? { ctz: e.timeZone } : {}),
      location: [
        e.details?.venueName,
        e.details?.venueAddress ||
          [e.city, e.country].filter(Boolean).join(", "),
      ]
        .filter(Boolean)
        .join(", "),
      details:
        e.description +
        "\n" +
        e.website +
        "\nDates: " +
        e.dateStatus +
        ". Verify with the organiser.",
    })
  );
}
function foldICS(line: string) {
  let out = "",
    size = 0;
  for (const c of line) {
    const bytes = new TextEncoder().encode(c).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += c;
    size += bytes;
  }
  return out;
}
export function makeEventICS(
  e: DirectoryEvent,
  stamp = new Date().toISOString(),
) {
  if (!e.start) return undefined;
  const escape = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  const utc = (s: string) =>
    new Date(s)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const timed = e.details?.startsAt;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//3C Trix//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:" + escape(e.id) + "@events.3ctrix.com",
    "DTSTAMP:" + utc(stamp),
  ];
  const offset = (s: string) => /(?:[zZ]|[+-]\d\d:?\d\d)$/.test(s);
  const local = (s: string) =>
    s.replace(/[-:]/g, "").slice(0, 15).padEnd(15, "0");
  const dateLine = (key: string, value: string) =>
    offset(value)
      ? key + ":" + utc(value)
      : key + ";TZID=" + e.timeZone + ":" + local(value);
  if (timed && (offset(timed) || e.timeZone)) {
    lines.push(dateLine("DTSTART", timed));
    if (e.details?.endsAt) lines.push(dateLine("DTEND", e.details.endsAt));
  } else {
    const end = new Date((e.end || e.start) + "T12:00:00Z");
    end.setUTCDate(end.getUTCDate() + 1);
    lines.push(
      "DTSTART;VALUE=DATE:" + e.start.replaceAll("-", ""),
      "DTEND;VALUE=DATE:" + end.toISOString().slice(0, 10).replaceAll("-", ""),
    );
  }
  lines.push(
    "SUMMARY:" + escape(e.name),
    "LOCATION:" +
      escape(
        [
          e.details?.venueName,
          e.details?.venueAddress ||
            [e.city, e.country].filter(Boolean).join(", "),
        ]
          .filter(Boolean)
          .join(", "),
      ),
    "DESCRIPTION:" +
      escape(
        e.description +
          "\nDates: " +
          dateBucket(e) +
          ". " +
          (!timed
            ? "No start time is published; saved as an all-day placeholder. "
            : "") +
          "Verify details with the organiser.\n" +
          e.website,
      ),
  );
  if (safeURL(e.website)) lines.push("URL:" + e.website);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldICS).join("\r\n") + "\r\n";
}
