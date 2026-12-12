import {
  categories,
  dateLabel,
  eventPath,
  normalize,
  filterEvents,
  initialEventFilters,
  todayISO,
  type DirectoryEvent,
} from "./events.ts";
export const SITE = "https://3ctrix.com";
export const slugify = (s: string) =>
  normalize(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export type EventSummary = Pick<
  DirectoryEvent,
  | "id"
  | "slug"
  | "name"
  | "city"
  | "country"
  | "countryCode"
  | "start"
  | "end"
  | "topics"
  | "dateStatus"
  | "reachIndex"
  | "rating"
>;
export type EventCollection = {
  slug: string;
  type: "category" | "city" | "month" | "guide";
  title: string;
  description: string;
  updatedAt: string;
  ids: string[];
};
export const discoveryGuides = [
  {
    slug: "ai-europe",
    title: "AI conferences & events in Europe",
    description:
      "Find upcoming AI conferences, developer events and research meetings in Europe. Compare dates and cities, then check venues, tickets and official event links.",
    category: "AI",
    region: "Europe",
    city: "",
    country: "",
    note: "Explore applied AI, research and developer gatherings across Europe. Start with the next dates, or open the map to compare destinations.",
  },
  {
    slug: "ai-usa",
    title: "AI conferences & events in the USA",
    description:
      "Find upcoming AI conferences, developer events and research meetings in the United States. Compare dates, cities, venues and official ticket links.",
    category: "AI",
    region: "",
    city: "",
    country: "US",
    note: "Explore the US AI calendar across research, development and applied AI. Compare destinations and dates, then open an edition for its recorded venue and booking details.",
  },
  {
    slug: "ai-san-francisco",
    title: "AI conferences & events in San Francisco",
    description:
      "Explore upcoming AI conferences and developer events in San Francisco. Find dates, venues and official booking links, and save a shortlist to plan with friends.",
    category: "AI",
    region: "",
    city: "San Francisco",
    country: "US",
    note: "A San Francisco shortlist for people building, researching or applying AI. This page covers the city itself; the US collection includes other Bay Area destinations.",
  },
] as const;
export function guideEvents(
  events: DirectoryEvent[],
  guide: (typeof discoveryGuides)[number],
  today = todayISO(),
) {
  return filterEvents(
    events,
    {
      ...initialEventFilters,
      category: guide.category,
      country: guide.country,
      region: guide.region,
    },
    today,
  ).filter((e) => !guide.city || (e.city === guide.city && e.precision === "city"));
}
export function guideExplorerURL(guide: (typeof discoveryGuides)[number]) {
  const query = new URLSearchParams({ sort: "date", view: "map" });
  if (guide.category) query.set("category", guide.category);
  if (guide.country) query.set("country", guide.country);
  if (guide.region) query.set("region", guide.region);
  if (guide.city) query.set("q", guide.city);
  return "/events?" + query;
}
export function eventCollections(events: DirectoryEvent[], today = todayISO()) {
  const result: EventCollection[] = [];
  const add = (
    slug: string,
    type: EventCollection["type"],
    title: string,
    description: string,
    list: DirectoryEvent[],
  ) => {
    if (list.length)
      result.push({
        slug,
        type,
        title,
        description,
        ids: list.map((e) => e.id),
        updatedAt: list
          .map((e) => e.updatedAt || e.verifiedAt || "2026-12-09")
          .sort()
          .at(-1)!,
      });
  };
  for (const guide of discoveryGuides) {
    add(guide.slug, "guide", guide.title, guide.description, guideEvents(events, guide, today));
    const collection = result.find((c) => c.slug === guide.slug);
    if (collection && collection.updatedAt < "2026-12-12") collection.updatedAt = "2026-12-12";
  }
  for (const category of categories)
    add(
      slugify(category),
      "category",
      category + " events",
      `Discover ${category} conferences, expos and meetups around the world. Browse dates, locations and official booking links.`,
      events.filter((e) => e.topics.includes(category)),
    );
  const places = new Map<string, DirectoryEvent[]>();
  for (const e of events)
    if (e.city && e.precision === "city") {
      const key = slugify(e.city);
      if (!places.has(key)) places.set(key, []);
      places.get(key)!.push(e);
    }
  for (const [slug, list] of places) {
    const countries = [...new Set(list.map((e) => e.country))].join(", ");
    add(
      slug,
      "city",
      "Events in " + list[0].city,
      `Explore technology conferences and events in ${list[0].city}, ${countries}. Find dates, topics and organiser information.`,
      list,
    );
  }
  const months = [
    ...new Set(
      events
        .filter((e) => e.start)
        .flatMap((e) => {
          const out = [];
          let month = e.start.slice(0, 7);
          while (month <= (e.end || e.start).slice(0, 7) && out.length < 24) {
            out.push(month);
            const d = new Date(month + "-01T12:00Z");
            d.setUTCMonth(d.getUTCMonth() + 1);
            month = d.toISOString().slice(0, 7);
          }
          return out;
        }),
    ),
  ].sort();
  for (const month of months) {
    const label = new Intl.DateTimeFormat("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(month + "-01T12:00Z"));
    add(
      month,
      "month",
      "Events in " + label,
      `Plan ${label} with AI, technology, crypto and fintech events. Explore official dates, places and booking information.`,
      events.filter(
        (e) =>
          e.start.slice(0, 7) <= month &&
          (e.end || e.start).slice(0, 7) >= month &&
          e.start,
      ),
    );
  }
  return result;
}
export function eventDescription(e: DirectoryEvent) {
  return `${e.name}. ${dateLabel(e)}${e.city ? ", " + e.city : ""}${e.countryCode ? ", " + e.country : ""}. ${e.topics.join(", ")}. Explore the venue, tickets and official event information.`.slice(
    0,
    300,
  );
}
export function eventSchema(e: DirectoryEvent) {
  const knownCity =
    e.city && !/^(TBA|To be announced|To be confirmed)$/i.test(e.city);
  const place =
    e.countryCode || knownCity
      ? {
          "@type": "Place",
          name: e.details?.venueName || (knownCity ? e.city : e.country),
          address: {
            "@type": "PostalAddress",
            ...(knownCity ? { addressLocality: e.city } : {}),
            ...(e.countryCode ? { addressCountry: e.countryCode } : {}),
            ...(e.details?.venueAddress
              ? { streetAddress: e.details.venueAddress }
              : {}),
          },
        }
      : undefined;
  const virtual =
    e.format === "Online"
      ? { "@type": "VirtualLocation", url: e.website || SITE + eventPath(e) }
      : undefined;
  const url = SITE + eventPath(e);
  if (!e.start || e.dateStatus !== "confirmed" || (!virtual && !place))
    return {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": url + "#page",
      url,
      name: e.name,
      description: eventDescription(e),
      inLanguage: "en",
      dateModified: e.updatedAt,
      about: {
        "@type": "Thing",
        name: e.name,
        ...(e.website ? { sameAs: e.website } : {}),
      },
    };
  const price = e.details?.priceFrom;
  const ticketURL = e.details?.ticketURL || e.editorial?.ticketURL;
  const offer =
    price &&
    ticketURL &&
    Number.isFinite(price.amount) &&
    price.amount >= 0 &&
    /^[A-Z]{3}$/.test(price.currency) &&
    (!price.validUntil ||
      price.validUntil >= new Date().toISOString().slice(0, 10))
      ? {
          "@type": "Offer",
          url: ticketURL,
          price: price.amount,
          priceCurrency: price.currency,
          ...(price.validUntil ? { validThrough: price.validUntil } : {}),
        }
      : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    "@id": url + "#event",
    name: e.name,
    description: e.description || eventDescription(e),
    keywords: e.topics.join(", "),
    ...(e.website ? { sameAs: e.website } : {}),
    ...(offer ? { offers: offer } : {}),
    url: SITE + eventPath(e),
    image: SITE + "/api/events/og/" + e.slug + "?v=" + (e.contentVersion || 1),
    ...(e.start
      ? {
          startDate: e.details?.startsAt || e.start,
          endDate: e.details?.endsAt || e.end || e.start,
        }
      : {}),
    ...(virtual || place
      ? {
          location:
            e.format === "Hybrid" && place && e.website
              ? [place, { "@type": "VirtualLocation", url: e.website }]
              : virtual || place,
        }
      : {}),
    ...(["Online", "Hybrid", "In person"].includes(e.format)
      ? {
          eventAttendanceMode:
            "https://schema.org/" +
            (e.format === "Online"
              ? "OnlineEventAttendanceMode"
              : e.format === "Hybrid"
                ? "MixedEventAttendanceMode"
                : "OfflineEventAttendanceMode"),
        }
      : {}),
    eventStatus: "https://schema.org/EventScheduled",
  };
}
