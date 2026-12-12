import type { DirectoryEvent } from "./events";

// Keep previously shared city collection links after canonical English names change.
export function legacyCityCollectionPath(slug: string): string | undefined {
  return (
    {
      brugge: "/events/bruges",
      nurnberg: "/events/nuremberg",
      goteborg: "/events/gothenburg",
      geneve: "/events/geneva",
      gent: "/events/ghent",
      luzern: "/events/lucerne",
      sevilla: "/events/seville",
    } as Record<string, string>
  )[slug];
}

export function currentEventPrice(event: DirectoryEvent, today: string) {
  const price = event.details?.priceFrom;
  if (
    !price ||
    !Number.isFinite(price.amount) ||
    price.amount < 0 ||
    !/^[A-Z]{3}$/.test(price.currency) ||
    (price.validUntil && price.validUntil < today)
  )
    return undefined;
  return price;
}
