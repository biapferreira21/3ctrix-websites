import {
  categories,
  dateLabel,
  eventPath,
  normalize,
  type DirectoryEvent,
} from "./events";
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
>;
export type EventCollection = {
  slug: string;
  type: "category" | "city" | "month";
  title: string;
  description: string;
  updatedAt: string;
  ids: string[];
};
export function eventCollections(events: DirectoryEvent[]) {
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
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.name,
    description: eventDescription(e),
    url: SITE + eventPath(e),
    image: SITE + "/api/events/og/" + e.slug + "?v=" + (e.contentVersion || 1),
    ...(e.start
      ? {
          startDate: e.details?.startsAt || e.start,
          endDate: e.details?.endsAt || e.end || e.start,
        }
      : {}),
    ...(virtual || place ? { location: virtual || place } : {}),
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
