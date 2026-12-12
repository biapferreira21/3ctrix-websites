import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventsDirectory } from "@/components/events/EventsDirectory";
import { EventDiscoveryResults } from "@/components/events/EventDiscoveryResults";
import { EventPicks } from "@/components/events/EventPicks";
import { readDiscoverySnapshot } from "@/lib/event-discovery.server";
import {
  categories,
  filterEvents,
  initialEventFilters,
  eventPath,
} from "@/lib/events";
import {
  DISCOVERY_SITE,
  directoryState,
  discoverySelection,
  discoveryPageURL,
  eventListSchema,
  indexableDirectoryQuery,
  queryParams,
} from "@/lib/event-discovery";
import "./events.css";
export const dynamic = "force-dynamic";
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const p = queryParams(await searchParams),
    page = directoryState(p).page,
    index = indexableDirectoryQuery(p);
  const title =
    "Technology Events & Conferences" +
    (page ? ` — Page ${page + 1}` : "") +
    " | 3C Trix Atlas";
  const description =
    "Find AI, blockchain, fintech and technology conferences worldwide. Explore event dates, venues, tickets, a world map, calendar and 3C Trix recommendations.";
  return {
    title,
    description,
    alternates: {
      canonical: discoveryPageURL("/events", index ? page : 0),
      types: {
        "application/json": "/events/feed.json",
        "application/rss+xml": "/events/feed.xml",
      },
    },
    robots: { index, follow: true, "max-image-preview": "large" },
    openGraph: {
      title,
      description,
      url: "/events",
      images: [
        {
          url: "/og.png",
          width: 1200,
          height: 615,
          alt: "3C Trix Events Atlas — technology conferences worldwide",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og.png"],
    },
  };
}
export default async function EventsPage({ searchParams }: Props) {
  const p = queryParams(await searchParams),
    snapshot = await readDiscoverySnapshot(),
    selection = discoverySelection(snapshot.events, p);
  const legacy = p.get("event");
  if (legacy) {
    const event = snapshot.events.find(
      (e) => e.id === legacy || e.aliasIds?.includes(legacy),
    );
    if (event) permanentRedirect(eventPath(event));
  }
  if (
    selection.state.view !== "picks" &&
    selection.state.page > 0 &&
    !selection.items.length
  )
    notFound();
  const upcoming = filterEvents(snapshot.events, initialEventFilters),
    url =
      DISCOVERY_SITE +
      (indexableDirectoryQuery(p)
        ? discoveryPageURL("/events", selection.state.page)
        : "/events");
  const schema = eventListSchema(
    selection.items,
    url,
    "3C Trix Events Atlas",
    selection.state.page * 30,
  );
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": DISCOVERY_SITE + "/events#dataset",
    name: "3C Trix Events Atlas",
    description:
      "A curated directory of technology event editions, official links, dates and locations. Date and location certainty are recorded separately.",
    url: DISCOVERY_SITE + "/events",
    dateModified: snapshot.metadata.updatedAt,
    inLanguage: "en",
    isAccessibleForFree: true,
    creator: {
      "@type": "Organization",
      name: "3C Trix Studio",
      url: DISCOVERY_SITE,
    },
    distribution: {
      "@type": "DataDownload",
      encodingFormat: "application/json",
      contentUrl: DISCOVERY_SITE + "/events/feed.json",
    },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([schema, dataset]).replace(/</g, "\\u003c"),
        }}
      />
      <EventsDirectory
        metadataSnapshot={snapshot.metadata}
        initialState={selection.state}
        initialStats={{
          matching: selection.total,
          total: snapshot.events.length,
          categories: Object.fromEntries(
            categories.map((c) => [
              c,
              upcoming.filter((e) => e.topics.includes(c)).length,
            ]),
          ),
        }}
        initialContent={
          selection.state.view === "picks" ? (
            <EventPicks events={selection.items} loading={false} error="" />
          ) : (
            <EventDiscoveryResults
              events={selection.items}
              total={selection.total}
              page={selection.state.page}
              params={p}
            />
          )
        }
      />
    </>
  );
}
