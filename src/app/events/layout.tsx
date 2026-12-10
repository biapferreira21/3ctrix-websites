import { EventAccountProvider } from "@/components/events/EventAccount";
export default function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <EventAccountProvider>{children}</EventAccountProvider>;
}
