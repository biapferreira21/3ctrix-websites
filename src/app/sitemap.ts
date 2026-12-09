import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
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

  return routes.map(([path, priority]) => ({
    url: `${siteConfig.siteUrl}${path}`,
    lastModified: now,
    changeFrequency: path ? "monthly" : "weekly",
    priority,
  }));
}
