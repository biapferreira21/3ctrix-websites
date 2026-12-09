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
  followers: number | null;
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
const weights = { linkedin: 50, attendance: 30, exhibitors: 10, speakers: 10 };
const limits = {
  linkedin: 1_000_000,
  attendance: 200_000,
  exhibitors: 10_000,
  speakers: 5_000,
};
export function reach(e: DirectoryEvent) {
  const metrics = e.metrics.filter(
    (m) => m.scope !== "organizer" && Number.isFinite(m.value) && m.value >= 0,
  );
  if (!metrics.length) return { score: null, signals: 0 };
  const total = metrics.reduce((n, m) => n + weights[m.type], 0);
  const score = Math.round(
    (metrics.reduce(
      (n, m) =>
        n +
        weights[m.type] *
          Math.min(1, Math.log10(1 + m.value) / Math.log10(1 + limits[m.type])),
      0,
    ) /
      total) *
      100,
  );
  return { score, signals: metrics.length };
}
export type EventFilters = {
  search: string;
  category: string;
  country: string;
  period: string;
  confirmed: boolean;
  format: string;
};
export function filterEvents(
  events: DirectoryEvent[],
  f: EventFilters,
  today = todayISO(),
) {
  const q = normalize(f.search.trim());
  return events.filter(
    (e) =>
      (!q ||
        normalize(
          [e.name, e.fullName, e.city, e.country, ...e.topics].join(" "),
        ).includes(q)) &&
      (!f.category || e.topics.includes(f.category)) &&
      (!f.country || e.countryCode === f.country) &&
      (!f.format || e.format === f.format) &&
      (!f.confirmed || e.dateStatus === "confirmed") &&
      (!f.period ||
        (f.period === "upcoming"
          ? !e.start || (e.end || e.start) >= today
          : f.period === "tba"
            ? !e.start
            : e.start.slice(0, 7) <= f.period &&
              (e.end || e.start).slice(0, 7) >= f.period)),
  );
}
export function sortEvents(events: DirectoryEvent[], by: string) {
  const value = (e: DirectoryEvent) =>
    by === "audience"
      ? e.audienceScope === "organizer"
        ? -1
        : (e.followers ?? -1)
      : by === "attendance"
        ? (e.metrics.find((m) => m.type === "attendance")?.value ?? -1)
        : (reach(e).score ?? -1);
  return [...events].sort(
    (a, b) =>
      (by === "date"
        ? (a.start || "9999").localeCompare(b.start || "9999")
        : by === "name"
          ? 0
          : value(b) - value(a)) || a.name.localeCompare(b.name),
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
export function calendarLink(e: DirectoryEvent) {
  if (!e.start) return undefined;
  const end = new Date((e.end || e.start) + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + 1);
  const dates =
    e.start.replaceAll("-", "") +
    "/" +
    end.toISOString().slice(0, 10).replaceAll("-", "");
  return (
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: e.name,
      dates,
      location: [e.city, e.country].filter(Boolean).join(", "),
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
