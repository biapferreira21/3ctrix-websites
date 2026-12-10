import type { Metadata } from "next";
import { EventPageShell } from "@/components/events/EventPageShell";
import { EventPlansPage } from "@/components/events/EventPlans";
import "../events.css";
export const metadata: Metadata = {
  title: "Make an event plan | 3C Trix",
  description: "Save events and share a plan with friends.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Let’s make an event plan. | 3C Trix",
    images: [{ url: "/og.png" }],
  },
};
export default function PlansPage() {
  return (
    <EventPageShell>
      <EventPlansPage />
    </EventPageShell>
  );
}
