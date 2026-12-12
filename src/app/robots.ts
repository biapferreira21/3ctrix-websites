import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: ["Googlebot", "bingbot", "OAI-SearchBot", "ChatGPT-User"],
        allow: ["/", "/api/events/og/"],
        disallow: [
          "/api/",
          "/events/account$",
          "/events/manage$",
          "/events/analytics$",
          "/events/plans$",
        ],
      },
      {
        userAgent: "*",
        allow: ["/", "/api/events/og/"],
        disallow: [
          "/api/",
          "/events/account$",
          "/events/manage$",
          "/events/analytics$",
          "/events/plans$",
        ],
      },
    ],
    sitemap: `${siteConfig.siteUrl}/sitemap.xml`,
  };
}
