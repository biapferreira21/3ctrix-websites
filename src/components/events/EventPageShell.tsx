import { EventAccountControls } from "./EventAccount";
import { EventShare } from "./EventShare";
import { EventInstall } from "./EventInstall";
import Link from "next/link";
import { EventsNewsletter } from "./EventsNewsletter";
import { Logo } from "@/components/ui/Logo";
export function EventPageShell({
  children,
  newsletter = true,
}: {
  children: React.ReactNode;
  newsletter?: boolean;
}) {
  return (
    <div className="events-app ev-public-page">
      <header className="ev-header">
        <Link href="/" className="ev-brand">
          <Logo size={35} showName={false} />
          <b>3C Trix</b>
        </Link>
        <span>/</span>
        <Link href="/events">Events</Link>
        <EventAccountControls />
        <EventShare url="https://3ctrix.com/events" label="Share Atlas" />
        <Link href="/" className="ev-studio-link">
          Back to the studio
        </Link>
      </header>
      <main id="content" className="ev-public-main">
        {children}
        {newsletter && <EventsNewsletter />}
      </main>
      <footer className="ev-footer">
        <EventInstall />
        <Link href="/events">Explore all events</Link>
        <Link href="/events/browse">Browse collections</Link>
        <Link href="/events/guide">For agents & feeds</Link>
        <Link href="/#business-areas">Studio services</Link>
        <Link href="/politica-de-privacidade">Privacy policy</Link>
      </footer>
    </div>
  );
}
