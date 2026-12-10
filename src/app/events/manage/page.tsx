import type { Metadata } from "next";
import { EventPageShell } from "@/components/events/EventPageShell";
import { EventManager } from "@/components/events/EventManager";
import "../events.css";
export const metadata: Metadata = {
  title: "Manage events | 3C Trix",
  robots: { index: false, follow: false },
};
export default function ManagementPage() {
  return (
    <EventPageShell>
      <EventManager />
    </EventPageShell>
  );
}
