import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { legacyCityCollectionPath } from "@/lib/event-data-quality";
import { readEventCatalogue } from "@/lib/event-catalogue.server";
import {
  eventCollections,
  eventDescription,
  eventSchema,
  SITE,
} from "@/lib/event-pages";
import { EventPageShell } from "@/components/events/EventPageShell";
import { EventDetailPage } from "@/components/events/EventDetailPage";
import { EventCollectionPage } from "@/components/events/EventCollectionPage";
import { todayISO } from "@/lib/events";
import { pageFromQuery } from "@/lib/events";
import {
  discoveryPageURL,
  indexableDirectoryQuery,
  queryParams,
} from "@/lib/event-discovery";
import { readDiscoverySnapshot } from "@/lib/event-discovery.server";
import "../events.css";
export const dynamic = "force-dynamic";
const resolve = async (slug: string) => {
  const all = await readEventCatalogue();
  return {
    all,
    event: all.find((e) => e.slug === slug),
    collection: eventCollections(all).find((c) => c.slug === slug),
  };
};
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug } = await params,
    { event, collection } = await resolve(slug);
  if (!event && !collection) return {};
  const query = queryParams(await searchParams),
    page = pageFromQuery(query.get("page"));
  const title =
      (event
        ? event.name +
          (event.start && !event.name.includes(event.start.slice(0, 4))
            ? " " + event.start.slice(0, 4)
            : "") +
          (event.city ? " — " + event.city : "")
        : collection!.title + (page ? ` — Page ${page + 1}` : "")) +
      " | 3C Trix Events",
    description = event ? eventDescription(event) : collection!.description,
    url =
      SITE +
      (collection
        ? discoveryPageURL("/events/" + slug, page)
        : "/events/" + slug),
    image = event
      ? "/api/events/og/" + event.slug + "?v=" + (event.contentVersion || 1)
      : "/og.png";
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: indexableDirectoryQuery(query), follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      title,
      description,
      url,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
export default async function EventRoute({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params,
    { all, event, collection } = await resolve(slug);
  if (!event && !collection) {
    const target = legacyCityCollectionPath(slug);
    if (target) {
      const query = queryParams(await searchParams).toString();
      permanentRedirect(target + (query ? "?" + query : ""));
    }
    notFound();
  }
  const query = queryParams(await searchParams),
    page = pageFromQuery(query.get("page"));
  const collectionEvents = collection
    ? (await readDiscoverySnapshot()).events.filter(
        (e) =>
          collection.ids.includes(e.id) &&
          (!e.start || (e.end || e.start) >= todayISO()),
      )
    : [];
  if (collection && page > 0 && page * 30 >= collectionEvents.length)
    notFound();
  return (
    <EventPageShell>
      {event ? (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(eventSchema(event)).replace(
                /</g,
                "\\u003c",
              ),
            }}
          />
          <EventDetailPage event={event} asOf={todayISO()} />
        </>
      ) : (
        <EventCollectionPage
          page={page}
          path={"/events/" + slug}
          collection={{
            type: collection!.type,
            title: collection!.title,
            description: collection!.description,
          }}
          events={collectionEvents.map(
            ({
              id,
              slug,
              name,
              city,
              country,
              countryCode,
              start,
              end,
              topics,
              dateStatus,
              reachIndex,
              rating,
            }) => ({
              id,
              slug,
              name,
              city,
              country,
              countryCode,
              start,
              end,
              topics,
              dateStatus,
              reachIndex,
              rating,
            }),
          )}
          asOf={todayISO()}
        />
      )}
    </EventPageShell>
  );
}
