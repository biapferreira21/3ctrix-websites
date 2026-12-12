import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import { siteConfig } from "@/config/site";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { EventWebMCP } from "@/components/events/EventWebMCP";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: {
    default: "3C Trix | Events, Media, Research and Technology",
    template: "%s",
  },
  description:
    "3C Trix connects events, media, research and tailored digital tools to help people understand emerging technology and make better-informed decisions.",
  authors: [{ name: siteConfig.companyName }],
  creator: siteConfig.companyName,
  publisher: siteConfig.companyName,
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: siteConfig.companyName,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 615,
        alt: "3C Trix — events, media, research and technology",
      },
    ],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  robots: { index: true, follow: true, "max-image-preview": "large" },
};

export const viewport: Viewport = {
  themeColor: "#0E1712",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          rel="service-desc"
          href="/events/openapi.json"
          type="application/vnd.oai.openapi+json"
        />
        <link rel="alternate" href="/llms.txt" type="text/plain" />
        <link rel="help" href="/AGENTS.md" type="text/markdown" />
        <link
          rel="preload"
          href="/fonts/83afe278b6a6bb3c-s.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/0c89a48fa5027cee-s.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-sans">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          Skip to main content
        </a>
        {children}
        <EventWebMCP />
        <SiteAnalytics />
      </body>
    </html>
  );
}
