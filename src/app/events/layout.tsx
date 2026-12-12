import { EventAccountProvider } from "@/components/events/EventAccount";
import "./events.css";
export default function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <EventAccountProvider>{children}</EventAccountProvider>;
}
