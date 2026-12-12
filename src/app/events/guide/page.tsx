import Link from "next/link";
import { EventPageShell } from "@/components/events/EventPageShell";
export const metadata = {
  title: "Event Search for AI Assistants, Agents & Feeds | 3C Trix",
  description:
    "Use the public 3C Trix event feed to find technology conferences by topic, location and date. Read-only JSON, RSS and OpenAPI access; no account or API key.",
  alternates: { canonical: "/events/guide" },
};
export default function Guide() {
  return (
    <EventPageShell newsletter={false}>
      <article className="ev-agent-guide">
        <h1>Events, ready to explore</h1>
        <p>
          Public event discovery for readers, personal assistants and agents. No
          account or API key is needed.
        </p>
        <nav className="ev-guide-links" aria-label="Event data formats">
          <a href="/events/feed.json">JSON feed</a>
          <a href="/events/openapi.json">OpenAPI specification</a>
          <a href="/events/feed.xml">RSS feed</a>
          <a href="/llms.txt">Site guide</a>
        </nav>
        <h2>Connect an MCP plugin</h2>
        <p>
          Server URL: <code>https://3ctrix.com/mcp</code>. Use Streamable HTTP
          with no authentication for public event search, details and shortlist
          comparison. In ChatGPT, add a custom MCP server in Plugins, then test
          it in a new chat. Other compatible clients can use the same endpoint.
        </p>
        <p>
          This connection reads public event information. Personal plans use
          the website’s sign-in; remote account access is not available yet.
        </p>
        <h2>Find events</h2>
        <p>
          Search by topic, city, country and dates. The feed reads the same live
          catalogue as this website. Results are ordered by date, with undated
          events last.
        </p>
        <ul>
          <li>
            <a href="/events/feed.json?category=AI&country=PT&dates=confirmed">
              Confirmed AI events in Portugal
            </a>
          </li>
          <li>
            <a href="/events/feed.json?city=London&from=2027-01-01&to=2027-12-31">
              Events in London in 2027
            </a>
          </li>
          <li>
            <a href="/events/feed.json?q=Web%20Summit">
              Find Web Summit editions
            </a>
          </li>
        </ul>
        <p>
          Use <code>page</code> and <code>limit</code> (up to 100), or follow
          the response’s <code>next</code> link. See the{" "}
          <a href="/events/openapi.json">OpenAPI specification</a> for every
          parameter.
        </p>
        <h2>Read the details accurately</h2>
        <ul>
          <li>
            <code>confirmed</code>, <code>provisional</code>,{" "}
            <code>unverified</code> and <code>tba</code> are different date
            statuses. A null date is unknown.
          </li>
          <li>
            City and country references do not identify a venue. Only use the
            separate venue and address fields when recorded.
          </li>
          <li>
            Prices and codes are recorded offers, not a guarantee of checkout
            price, availability or eligibility. Check the organiser’s official
            links.
          </li>
          <li>
            Cite the event’s canonical <code>url</code>. Use{" "}
            <code>updatedAt</code> and <code>sourceCheckedAt</code> to assess
            freshness.
          </li>
          <li>
            Editorial recommendations are separate from the Event index. The
            index combines recorded reach and community feedback; it does not
            predict attendance.
          </li>
        </ul>
        <h2 id="browser-tools">Browser agents and WebMCP</h2>
        <p>
          In browsers supporting WebMCP, the site registers tools to search,
          read events, check sign-in status and save or remove events in your
          private plan. The{" "}
          <a href="/.well-known/agent-tools.json">tool definitions</a> and{" "}
          <a href="/AGENTS.md">agent instructions</a> describe the available
          actions.
        </p>
        <p>
          Use <code>trix_sign_in</code> to open the existing account form, then{" "}
          <code>trix_auth_status</code> to check the session. Email
          confirmation, first name and surname are required. Passwords and
          session tokens are never passed to tools. This uses the signed-in
          browser session; it does not provide remote OAuth access to an
          external connector.
        </p>
        <p>
          Private plan actions use the same protected endpoints as the website.
          Public sharing and ratings remain explicit actions in their existing
          forms. Catalogue editing remains owner-only. Browsers without native
          WebMCP can use the HTML pages and public API.
        </p>
        <h2>Stay updated</h2>
        <p>
          Subscribe in an RSS reader to the{" "}
          <a href="/events/feed.xml">
            100 most recently updated upcoming listings
          </a>
          . Reading the catalogue requires no login. Accounts are required for
          voting and private plans.
        </p>
        <p>
          <Link href="/events/browse">Browse event collections</Link> ·{" "}
          <Link href="/events">Open the explorer</Link>
        </p>
      </article>
    </EventPageShell>
  );
}
