import type { DirectoryEvent } from "./events";

export function surpriseEvent<T extends { id: string }>(
  events: T[],
  recent: readonly string[],
  random = Math.random,
): T | undefined {
  if (!events.length) return undefined;
  const unseen = events.filter((event) => !recent.includes(event.id));
  const alternatives = events.filter(
    (event) => event.id !== recent[recent.length - 1],
  );
  const pool = unseen.length
    ? unseen
    : alternatives.length
      ? alternatives
      : events;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export function comparisonPrice(event: DirectoryEvent, today: string) {
  const price = event.details?.priceFrom;
  if (
    !price ||
    !Number.isFinite(price.amount) ||
    price.amount < 0 ||
    (price.validUntil && price.validUntil < today)
  )
    return "Price TBA";
  try {
    return (
      "From " +
      new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: price.currency,
        maximumFractionDigits: 2,
      }).format(price.amount)
    );
  } catch {
    return "Price TBA";
  }
}

export function explorationLocation(event: DirectoryEvent) {
  return (
    [
      ...new Set(
        [event.city, event.country].filter(
          (value) => value && !/^(?:tba|to be confirmed)$/i.test(value),
        ),
      ),
    ].join(", ") || "Location TBA"
  );
}
