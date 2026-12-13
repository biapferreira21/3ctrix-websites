import { safeURL, type DirectoryEvent } from "./events.ts";
import { currentEventPrice } from "./event-data-quality.ts";
import { hasActiveEventCode } from "./event-offers.ts";

export function eventDetailPresentation(event: DirectoryEvent, today: string) {
  const end = event.end || event.start;
  const ended = Boolean(end && end < today);
  const price = currentEventPrice(event, today);
  const city = [event.city, event.country].filter(
    (value) =>
      value && !/^(?:tba|to be confirmed|to be announced)$/i.test(value),
  );
  const location = [...new Set(city)].join(", ") || "Location TBA";
  const physicalVenue = event.format !== "Online";
  const known = (value?: string) =>
    value &&
    !/^(?:tba|tbc|to be announced|to be confirmed|online|virtual)$/i.test(
      value.trim(),
    )
      ? value
      : undefined;
  const venue = physicalVenue ? known(event.details?.venueName) : undefined;
  const address = physicalVenue
    ? known(event.details?.venueAddress)
    : undefined;
  const map =
    physicalVenue && (venue || address)
      ? "https://www.google.com/maps/search/?" +
        new URLSearchParams({
          api: "1",
          query: address || [venue, ...city].filter(Boolean).join(", "),
        })
      : undefined;
  const offer =
    !ended && hasActiveEventCode(event, today)
      ? safeURL(event.editorial?.ticketURL || "")
      : undefined;
  const ticket = !ended && (offer || safeURL(event.details?.ticketURL || ""));
  const primaryHref = ticket || safeURL(event.website);
  return {
    ended,
    price,
    location: event.format === "Online" ? "Online" : location,
    venue,
    address,
    map,
    state: ended
      ? "Past edition"
      : !event.start
        ? "Dates TBA"
        : event.dateStatus === "confirmed"
          ? "Confirmed dates"
          : event.dateStatus === "unverified"
            ? "Needs confirmation"
            : "Provisional dates",
    primaryHref,
    primaryLabel: ticket ? "Tickets & registration" : "Official website",
    sponsored: Boolean(
      offer && ticket === offer && event.editorial?.ambassador,
    ),
    priceLabel: price
      ? (ended ? "Recorded price " : "From ") +
        new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: price.currency,
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        }).format(price.amount)
      : "Price TBA",
  };
}

export function eventStartTime(event: DirectoryEvent) {
  const start = event.details?.startsAt;
  if (
    !start ||
    !Number.isFinite(Date.parse(start)) ||
    !/T\d\d:\d\d/.test(start) ||
    start === event.details?.endsAt
  )
    return { time: "Time TBA", zone: "" };
  const offset = start.match(/(Z|[+-]\d\d:?\d\d)$/i)?.[1];
  if (offset && event.timeZone && Number.isFinite(Date.parse(start))) {
    try {
      return {
        time: new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: event.timeZone,
        }).format(new Date(start)),
        zone: event.timeZone,
      };
    } catch {
      /* Retain the published clock and offset if the zone is unavailable. */
    }
  }
  return {
    time: start.slice(11, 16),
    zone: offset?.replace(/^Z$/i, "UTC").replace(/^([+-])/, "UTC$1") || "",
  };
}

export function eventDateSummary(event: Pick<DirectoryEvent, "start" | "end">) {
  if (!event.start) return "Dates to be announced";
  const end = event.end || event.start;
  const date = (value: string, year = true) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(new Date(value + "T12:00:00Z"));
  if (end === event.start) return date(event.start);
  if (end.slice(0, 7) === event.start.slice(0, 7))
    return `${Number(event.start.slice(8))}–${date(end)}`;
  return `${date(event.start, end.slice(0, 4) !== event.start.slice(0, 4))} – ${date(end)}`;
}
