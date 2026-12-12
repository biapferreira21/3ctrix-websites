import { EventAccountProvider } from "@/components/events/EventAccount";
import type { Metadata, Viewport } from "next";
import "./events.css";
export const metadata: Metadata = {
  manifest: "/events/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "3C Trix Atlas",
    statusBarStyle: "default",
  },
  icons: { apple: "/events/app/atlas-192.png" },
};
export const viewport: Viewport = { themeColor: "#f8f6f0" };
export default function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <EventAccountProvider>{children}</EventAccountProvider>;
}
