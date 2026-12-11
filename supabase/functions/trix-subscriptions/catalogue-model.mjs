export const eventCategories = [
  "AI",
  "Crypto",
  "Tech",
  "Fintech",
  "Software",
  "Robotics",
  "Automation",
];
const text = (v, max = 5000) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";
export const fold = (v) =>
  text(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const slugifyEvent = (v) =>
  fold(v)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 160);
const url = (v) => {
  try {
    const u = new URL(text(v, 2000));
    return ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
};
const logoBase =
  "https://jvvixaznbjjssghghicw.supabase.co/storage/v1/object/public/event-logos/";
export const safeLogo = (v) => {
  const value = url(v);
  return value &&
    (value.startsWith(logoBase) ||
      new URL(value).origin === "https://3ctrix.com")
    ? value
    : "";
};
export function editorialFields(value, includeDraft = false) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const enabled = value.enabled === true;
  if (!includeDraft && !enabled) return undefined;
  const expiresOn = date(value.expiresOn);
  return {
    enabled,
    ambassador: value.ambassador === true,
    note: text(value.note, 240),
    code: text(value.code, 50),
    benefit: text(value.benefit, 120),
    ticketURL: url(value.ticketURL),
    postURL: url(value.postURL),
    expiresOn,
    order: Math.max(0, Math.min(99, Math.floor(Number(value.order) || 0))),
  };
}
const date = (v) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v || "") &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v
    ? v
    : "";
const safeDetails = (d) => {
  if (!d || typeof d !== "object" || Array.isArray(d)) return undefined;
  const out = {};
  for (const k of [
    "startsAt",
    "endsAt",
    "venueName",
    "venueAddress",
    "qualification",
  ])
    if (text(d[k])) out[k] = text(d[k], 1000);
  for (const k of ["ticketURL", "agendaURL", "speakersURL"])
    if (url(d[k])) out[k] = url(d[k]);
  for (const k of ["speakers", "ticketTypes"])
    if (Array.isArray(d[k]))
      out[k] = d[k].slice(0, 100).map((v) => text(v, 150));
  const p = d.priceFrom;
  if (
    p &&
    Number.isFinite(p.amount) &&
    p.amount >= 0 &&
    /^[A-Z]{3}$/.test(p.currency)
  )
    out.priceFrom = {
      amount: p.amount,
      currency: p.currency,
      label: text(p.label, 200),
      tax: text(p.tax, 200),
      asOf: date(p.asOf),
      ...(date(p.validUntil) ? { validUntil: date(p.validUntil) } : {}),
    };
  return Object.keys(out).length ? out : undefined;
};
export function publicEvent(row) {
  const d = row.data || {},
    topics = (Array.isArray(row.topics) ? row.topics : []).filter((v) =>
      eventCategories.includes(v),
    );
  const coords =
    Array.isArray(d.coordinates) &&
    d.coordinates.length === 2 &&
    d.coordinates.every(Number.isFinite) &&
    Math.abs(d.coordinates[0]) <= 90 &&
    Math.abs(d.coordinates[1]) <= 180
      ? d.coordinates
      : null;
  const start = date(row.start_date),
    end = date(row.end_date) || start;
  const e = {
    id: row.id,
    contentVersion: row.revision || 1,
    slug: row.slug,
    name: text(row.name, 300),
    fullName: text(d.fullName, 300),
    description: text(row.description),
    category: topics[0] || "Tech",
    topics: topics.length ? topics : ["Tech"],
    kind: text(d.kind, 120) || "Event",
    format: ["In person", "Hybrid", "Online", "To be confirmed"].includes(
      row.format,
    )
      ? row.format
      : "To be confirmed",
    country: text(row.country, 150) || "TBA",
    city: text(row.city, 150) || "TBA",
    countryCode: /^[A-Z]{2}$/.test(d.countryCode || "") ? d.countryCode : "",
    coordinates: coords,
    precision: coords
      ? d.precision === "city"
        ? "city"
        : "country"
      : "unlocated",
    start,
    end,
    dateStatus:
      start && ["confirmed", "provisional", "unverified"].includes(d.dateStatus)
        ? d.dateStatus
        : start
          ? "provisional"
          : "tba",
    dateNote: "",
    notes: "",
    website: url(row.website),
    linkStatus: text(d.linkStatus, 100),
    linkedin: url(d.linkedin),
    pageName: text(d.pageName, 200),
    socials: {},
    source: "Event catalogue",
    alsoListed: "",
    verifiedAt: date(d.verifiedAt),
    origin: text(d.origin, 100) || "owner",
    audienceScope: ["event", "series", "organizer"].includes(d.audienceScope)
      ? d.audienceScope
      : "event",
    metrics: [],
    updatedAt: String(row.updated_at || "").slice(0, 10),
    region: text(d.region, 60),
    reviewStatus: d.reviewStatus === "reviewed" ? "reviewed" : "needs-review",
    reachIndex: {
      score: Math.max(
        0,
        Math.min(100, Math.round(Number(d.reachIndex?.score) || 0)),
      ),
      signals: Math.max(
        0,
        Math.min(4, Math.round(Number(d.reachIndex?.signals) || 0)),
      ),
      version: 2,
    },
  };
  for (const [k, v] of Object.entries(d.socials || {}))
    if (url(v)) e.socials[text(k, 40)] = url(v);
  e.metrics = (Array.isArray(d.metrics) ? d.metrics : [])
    .filter(
      (m) =>
        ["attendance", "speakers", "exhibitors"].includes(m.type) &&
        Number.isFinite(m.value) &&
        m.value >= 0,
    )
    .map((m) => ({
      type: m.type,
      value: m.value,
      source: url(m.source),
      label: text(m.label, 200),
      asOf: date(m.asOf),
      scope: ["event", "series", "organizer"].includes(m.scope)
        ? m.scope
        : "event",
      ...(m.edition ? { edition: text(m.edition, 100) } : {}),
      ...(m.qualification ? { qualification: text(m.qualification, 300) } : {}),
    }));
  for (const k of ["aliases", "aliasIds"])
    if (Array.isArray(d[k])) e[k] = d[k].slice(0, 100).map((v) => text(v, 300));
  for (const k of ["sharedSeriesWith", "timeZone", "timeZoneSource"])
    if (text(d[k])) e[k] = text(d[k], 200);
  if (url(d.descriptionSource)) e.descriptionSource = url(d.descriptionSource);
  if (Array.isArray(d.detailsSources))
    e.detailsSources = d.detailsSources
      .filter((s) => url(s.url))
      .slice(0, 30)
      .map((s) => ({ url: url(s.url), asOf: date(s.asOf) }));
  const post = url(d.postURL);
  if (post) e.postURL = post;
  const logo = safeLogo(d.logoURL);
  if (logo) e.logoURL = logo;
  const editorial = editorialFields(d.editorial);
  if (editorial) e.editorial = editorial;
  const details = safeDetails(d.details);
  if (details) e.details = details;
  return e;
}
export function eventRow(input, previous) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Please check the event.");
  const name = text(input.name, 300);
  if (!name) throw Error("Enter an event name.");
  const topics = (Array.isArray(input.topics) ? input.topics : []).filter((v) =>
    eventCategories.includes(v),
  );
  if (!topics.length) throw Error("Choose at least one category.");
  const start = date(input.start),
    end = date(input.end) || start;
  if (
    (input.start && !start) ||
    (input.end && !date(input.end)) ||
    (end && (!start || end < start))
  )
    throw Error("Check the event dates.");
  if (input.website && !url(input.website))
    throw Error("Use a full http or https website address.");
  const id = previous?.id || "ev-" + crypto.randomUUID();
  let slug =
    previous?.slug ||
    slugifyEvent(
      name +
        (start
          ? !name.includes(start.slice(0, 4))
            ? " " + start.slice(0, 4)
            : ""
          : " event"),
    );
  if (/^\d{4}-\d{2}$/.test(slug)) slug += "-event";
  if (!slug) slug = "event-" + id.slice(-12);
  if (
    [
      "manage",
      "account",
      "plans",
      "ai",
      "crypto",
      "tech",
      "fintech",
      "software",
      "robotics",
      "automation",
      "calendar",
      "map",
      "categories",
    ].includes(slug)
  )
    slug += "-event";
  const base = { ...(previous?.data || {}), ...input };
  const row = {
    id,
    slug,
    name,
    description: text(input.description),
    city: text(input.city, 150) || "TBA",
    country: text(input.country, 150) || "TBA",
    start_date: start || null,
    end_date: end || null,
    topics: [...new Set(topics)],
    website: url(input.website),
    format: input.format || "To be confirmed",
    status: ["draft", "published", "archived"].includes(input.status)
      ? input.status
      : "draft",
    data: base,
  };
  const clean = publicEvent(row);
  row.data = eventExtras({ ...clean, updatedAt: undefined });
  const draft = editorialFields(base.editorial, true);
  if (draft) row.data.editorial = draft;
  return row;
}
export function eventExtras(e) {
  const out = { ...e };
  for (const k of [
    "id",
    "slug",
    "name",
    "description",
    "city",
    "country",
    "start",
    "end",
    "topics",
    "website",
    "format",
    "updatedAt",
    "contentVersion",
    "followers",
    "rating",
    "status",
    "revision",
  ])
    delete out[k];
  return out;
}
export function importRow(e) {
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    description: e.description || "",
    city: e.city || "TBA",
    country: e.country || "TBA",
    start_date: e.start || null,
    end_date: e.end || e.start || null,
    topics: e.topics,
    website: e.website || "",
    format: e.format || "To be confirmed",
    data: eventExtras(e),
    status: "published",
    updated_at: e.updatedAt ? e.updatedAt + "T00:00:00Z" : undefined,
  };
}
