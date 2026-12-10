import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { readEventCatalogue } from "@/lib/event-catalogue.server";
import { eventCollections } from "@/lib/event-pages";
import routeDates from "@/content/events/route-lastmod.json";
import catalogueMeta from "@/content/events/catalogue-meta.json";

export default function sitemap(): MetadataRoute.Sitemap {
  const events = readEventCatalogue();
  const routes = [
    ["", 1],
    ["/research", 0.9],
    ["/events", 0.9],
    ["/automations", 0.9],
    ["/about", 0.8],
    ["/cv", 0.8],
    [siteConfig.urls.privacy, 0.3],
    [siteConfig.urls.terms, 0.3],
  ] as const;

  return [
    ...routes.map(([path, priority]) => ({
      url: `${siteConfig.siteUrl}${path}`,
      lastModified:
        path === "/events"
          ? catalogueMeta.updatedAt
          : routeDates[(path || "/") as keyof typeof routeDates] ||
            "2026-12-09",
      changeFrequency: (path ? "monthly" : "weekly") as "monthly" | "weekly",
      priority,
    })),
    ...events.map((e) => ({
      url: `${siteConfig.siteUrl}/events/${e.slug}`,
      lastModified: e.updatedAt || e.verifiedAt || catalogueMeta.snapshotAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...eventCollections(events).map((c) => ({
      url: `${siteConfig.siteUrl}/events/${c.slug}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
