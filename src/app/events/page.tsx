import type { Metadata } from "next";
import { EventsDirectory } from "@/components/events/EventsDirectory";
import report from "@/content/events/import-report.json";
import "./events.css";

export const metadata: Metadata = {
  title: "Events Explorer — AI, Tech, Crypto & More | 3C Trix",
  description:
    "Discover technology events around the world. Explore a globe, calendar, category collections and a transparent audience ranking. Dates and sources included.",
  alternates: { canonical: "/events" },
  openGraph: {
    title: "Find your next big idea. | 3C Trix Events",
    url: "/events",
    description:
      "A world of AI, technology, crypto and fintech events. Explore by place, date or topic.",
  },
};

export default function EventsPage() {
  return <EventsDirectory total={report.total} measured={report.followers} />;
}
