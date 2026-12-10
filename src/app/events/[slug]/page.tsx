import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
import "../events.css";
export const dynamic = "force-static";
export const dynamicParams = false;
let cachedCollections: ReturnType<typeof eventCollections> | undefined;
const collections = () =>
  (cachedCollections ??= eventCollections(readEventCatalogue()));
const resolve = (slug: string) => {
  const all = readEventCatalogue();
  return {
    all,
    event: all.find((e) => e.slug === slug),
    collection: collections().find((c) => c.slug === slug),
  };
};
export function generateStaticParams() {
  const all = readEventCatalogue();
  return [
    ...all.map((e) => ({ slug: e.slug! })),
    ...collections().map((c) => ({ slug: c.slug })),
  ];
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params,
    { event, collection } = resolve(slug);
  if (!event && !collection) return {};
  const title =
      (event
        ? event.name +
          (event.start && !event.name.includes(event.start.slice(0, 4))
            ? " " + event.start.slice(0, 4)
            : "") +
          (event.city ? " — " + event.city : "")
        : collection!.title) + " | 3C Trix Events",
    description = event ? eventDescription(event) : collection!.description,
    url = SITE + "/events/" + slug,
    image = event ? "/events/og/" + event.slug + ".webp" : "/og.png";
  return {
    title,
    description,
    alternates: { canonical: url },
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
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params,
    { all, event, collection } = resolve(slug);
  if (!event && !collection) notFound();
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
          collection={{
            type: collection!.type,
            title: collection!.title,
            description: collection!.description,
          }}
          events={all
            .filter((e) => collection!.ids.includes(e.id))
            .map(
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
              }),
            )}
          asOf={todayISO()}
        />
      )}
    </EventPageShell>
  );
}
