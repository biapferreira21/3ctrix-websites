import type { Metadata } from "next";
import { EventPageShell } from "@/components/events/EventPageShell";
import { EventAccountPage } from "@/components/events/EventAccount";
import "../events.css";
export const metadata: Metadata = {
  title: "Your account | 3C Trix Events",
  robots: { index: false, follow: false },
};
export default function AccountPage() {
  return (
    <EventPageShell>
      <EventAccountPage />
    </EventPageShell>
  );
}
