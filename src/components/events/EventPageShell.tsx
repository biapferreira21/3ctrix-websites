import Link from "next/link";
import { EventContribute, EventsNewsletter } from "./EventContribute";
import { Logo } from "@/components/ui/Logo";
export function EventPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="events-app ev-public-page">
      <header className="ev-header">
        <Link href="/" className="ev-brand">
          <Logo size={35} showName={false} />
          <b>3C Trix</b>
        </Link>
        <span>/</span>
        <Link href="/events">Events</Link>
        <Link href="/" className="ev-studio-link">
          Back to the studio
        </Link>
      </header>
      <main id="content" className="ev-public-main">
        {children}
        <EventsNewsletter />
      </main>
      <footer className="ev-footer">
        <Link href="/events">Explore all events</Link>
        <EventContribute />
        <Link href="/#business-areas">Studio services</Link>
        <Link href="/politica-de-privacidade">Privacy policy</Link>
      </footer>
    </div>
  );
}
