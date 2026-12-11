import type { Metadata } from "next";
import { EventPageShell } from "@/components/events/EventPageShell";
import { SiteAnalyticsDashboard } from "@/components/events/SiteAnalyticsDashboard";
import "../events.css";
export const metadata: Metadata = {
  title: "Website analytics | 3C Trix",
  robots: { index: false, follow: false },
};
export default function AnalyticsPage() {
  return (
    <EventPageShell newsletter={false}>
      <SiteAnalyticsDashboard />
    </EventPageShell>
  );
}
