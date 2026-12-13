import fs from "node:fs";
import { pathToFileURL } from "node:url";

const englishCities = {
  Brugge: "Bruges",
  Nürnberg: "Nuremberg",
  Göteborg: "Gothenburg",
  Genève: "Geneva",
  Hyderābād: "Hyderabad",
  Thessaloníki: "Thessaloniki",
  Gent: "Ghent",
  Luzern: "Lucerne",
  Sevilla: "Seville",
};
const usStates = new Set(
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(
    " ",
  ),
);
const isoDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || "") &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const norm = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const website = (value) => {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && Boolean(u.hostname);
  } catch {
    return false;
  }
};

// Read-only audit of the public projection. Missing facts are review work, not permission to guess.
export function auditEventData(
  snapshot,
  today = new Date().toISOString().slice(0, 10),
) {
  const events = Array.isArray(snapshot) ? snapshot : snapshot.events;
  if (!Array.isArray(events) || !isoDate(today))
    throw Error("A catalogue and an ISO audit date are required.");
  const errors = [],
    warnings = [],
    ids = new Set(),
    slugs = new Set(),
    editions = new Map();
  const coverage = {
    total: events.length,
    upcomingOrUndated: 0,
    retainedPastEditions: 0,
    withVenue: 0,
    withTickets: 0,
    withPrice: 0,
    confirmed: 0,
    provisional: 0,
    unverified: 0,
    tba: 0,
  };
  const issue = (list, e, code, detail) =>
    list.push({ id: e.id, name: e.name, code, detail });
  for (const e of events) {
    if (!e.id || ids.has(e.id))
      issue(errors, e, "duplicate-id", "Missing or duplicate event ID.");
    ids.add(e.id);
    if (!e.slug || slugs.has(e.slug))
      issue(
        errors,
        e,
        "duplicate-slug",
        "Missing or duplicate permanent event link.",
      );
    slugs.add(e.slug);
    if (
      (e.start && !isoDate(e.start)) ||
      (e.end && !isoDate(e.end)) ||
      (e.end && (!e.start || e.end < e.start))
    )
      issue(errors, e, "invalid-dates", "Check the start and end dates.");
    if (e.start && (e.end || e.start) < today) coverage.retainedPastEditions++;
    else coverage.upcomingOrUndated++;
    const bucket = !e.start
      ? "tba"
      : ["confirmed", "provisional", "unverified"].includes(e.dateStatus)
        ? e.dateStatus
        : "unverified";
    coverage[bucket]++;
    if (e.dateStatus === "confirmed" && !e.start)
      issue(
        errors,
        e,
        "confirmed-without-date",
        "A confirmed edition requires a date.",
      );
    if (e.city in englishCities)
      issue(warnings, e, "city-alias", englishCities[e.city]);
    if (e.countryCode === "US" && usStates.has(e.city))
      issue(
        warnings,
        e,
        "state-as-city",
        "A state abbreviation is not a city.",
      );
    if (!e.website)
      issue(warnings, e, "missing-website", "Official website not verified.");
    else if (!website(e.website))
      issue(errors, e, "invalid-website", "Expected an HTTP(S) URL.");
    if (
      /Conferência|negócios|automação|investimento|capítulos|circuito|Por anunciar|Por confirmar/i.test(
        [e.name, e.description, e.city, e.country].join(" "),
      )
    )
      issue(
        warnings,
        e,
        "untranslated-copy",
        "Review the visible English copy.",
      );
    if (
      e.precision === "city" &&
      (!Array.isArray(e.coordinates) ||
        e.coordinates.length !== 2 ||
        !e.coordinates.every(Number.isFinite) ||
        Math.abs(e.coordinates[0]) > 90 ||
        Math.abs(e.coordinates[1]) > 180)
    )
      issue(
        errors,
        e,
        "invalid-city-coordinates",
        "City precision requires a valid latitude/longitude pair.",
      );
    if (e.timeZone) {
      try {
        new Intl.DateTimeFormat("en", { timeZone: e.timeZone }).format();
      } catch {
        issue(errors, e, "invalid-timezone", "Expected an IANA time zone.");
      }
    }
    const d = e.details || {};
    coverage.withVenue += Boolean(d.venueName);
    coverage.withTickets += Boolean(d.ticketURL);
    coverage.withPrice += Boolean(d.priceFrom);
    for (const key of ["startsAt", "endsAt"])
      if (
        d[key] &&
        (!Number.isFinite(Date.parse(d[key])) || !/T\d\d:\d\d/.test(d[key]))
      )
        issue(errors, e, "invalid-time", key);
    if (d.startsAt && d.endsAt && Date.parse(d.endsAt) < Date.parse(d.startsAt))
      issue(errors, e, "reversed-times", "End time precedes start time.");
    if (d.startsAt && e.start && d.startsAt.slice(0, 10) !== e.start)
      issue(
        warnings,
        e,
        "time-date-mismatch",
        "Review the published local date versus the stored timestamp.",
      );
    if (
      d.startsAt &&
      d.endsAt &&
      Date.parse(d.endsAt) === Date.parse(d.startsAt)
    )
      issue(
        warnings,
        e,
        "placeholder-times",
        "Identical start/end timestamps need review before being displayed as conference hours.",
      );
    if (d.priceFrom) {
      const p = d.priceFrom;
      if (
        !Number.isFinite(p.amount) ||
        p.amount < 0 ||
        !/^[A-Z]{3}$/.test(p.currency)
      )
        issue(
          errors,
          e,
          "invalid-price",
          "Expected a non-negative amount and ISO currency.",
        );
      if (p.validUntil && (!isoDate(p.validUntil) || p.validUntil < today))
        issue(
          warnings,
          e,
          "expired-price",
          "Recheck the offer; do not present it as a current price.",
        );
    }
    if (d.speakers && new Set(d.speakers.map(norm)).size !== d.speakers.length)
      issue(warnings, e, "duplicate-speakers", "Repeated speaker name.");
    const key = [norm(e.name), norm(e.city), e.start || "", e.end || ""].join(
      "|",
    );
    if (editions.has(key))
      issue(warnings, e, "possible-duplicate", editions.get(key));
    else editions.set(key, e.id);
  }
  if (
    !Array.isArray(snapshot) &&
    snapshot.metadata?.total !== undefined &&
    snapshot.metadata.total !== events.length
  )
    errors.push({
      code: "count-mismatch",
      detail: "Metadata total differs from the actual catalogue length.",
    });
  return { asOf: today, coverage, errors, warnings };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2];
  if (!file)
    throw Error(
      "Usage: node scripts/audit-event-data.mjs <public-catalogue.json> [YYYY-MM-DD]",
    );
  const report = auditEventData(
    JSON.parse(fs.readFileSync(file, "utf8")),
    process.argv[3],
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length) process.exitCode = 1;
}
