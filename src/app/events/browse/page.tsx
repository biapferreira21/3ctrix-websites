import Link from "next/link";
import { EventPageShell } from "@/components/events/EventPageShell";
import { readEventSnapshot } from "@/lib/event-catalogue.server";
import { eventCollections } from "@/lib/event-pages";
import { filterEvents, initialEventFilters, todayISO } from "@/lib/events";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Browse Technology Events by Topic, City & Month | 3C Trix",
  description:
    "Find AI, crypto, fintech and software conferences by category, city and month. Browse the live 3C Trix Events Atlas without needing JavaScript.",
  alternates: { canonical: "/events/browse" },
};
export default async function Browse() {
  const { events } = await readEventSnapshot(),
    collections = eventCollections(filterEvents(events, initialEventFilters)),
    month = todayISO().slice(0, 7);
  return (
    <EventPageShell newsletter={false}>
      <h1>Find your next event</h1>
      <p>Browse by topic, city or month.</p>
      <div className="ev-browse-groups">
        {(
          [
            ["category", "By topic"],
            ["guide", "Start with a shortlist"],
            ["city", "By city"],
            ["month", "By month"],
          ] as const
        ).map(([type, title]) => (
          <section key={type}>
            <h2>{title}</h2>
            <ul className="ev-browse-links">
              {collections
                .filter(
                  (c) =>
                    c.type === type && (type !== "month" || c.slug >= month),
                )
                .map((c) => (
                  <li key={c.slug}>
                    <Link prefetch={false} href={"/events/" + c.slug}>
                      {c.title}
                      <span>{c.ids.length.toLocaleString("en-GB")}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <p>
        <Link href="/events">Open the interactive explorer</Link>
      </p>
    </EventPageShell>
  );
}
