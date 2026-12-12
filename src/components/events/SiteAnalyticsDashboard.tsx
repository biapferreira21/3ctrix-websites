"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, BarChart3 } from "lucide-react";
import { useEventAccount } from "./EventAccount";
import "./site-analytics.css";
type Row = { label: string; count: number; empty?: number; active?: number };
type Day = { day: string; pageviews: number; visitors: number; active?: number };
type Report = {
  days: number;
  since: string;
  generatedAt: string;
  startedAt: string | null;
  pageviews: number;
  visitors: number;
  active?: number;
  campaigns?: Row[];
  daily: Day[];
  pages: Row[];
  sources: Row[];
  countries: Row[];
  devices: Row[];
  actions: Row[];
  searches: Row[];
  views: Row[];
  filters: Row[];
  events: {
    id: string;
    name: string;
    slug: string;
    views: number;
    clicks: number;
    calendar: number;
    saves: number;
    ratings: number;
  }[];
};
const number = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const labels: Record<string, string> = {
  website: "Official website clicks",
  calendar: "Calendar actions",
  search: "Searches",
  search_empty: "Searches with no results",
  view: "Directory views",
  filter: "Filters used",
  sort: "Sort changes",
  save: "Events saved",
  rating: "Ratings saved",
  share: "Shares",
  newsletter: "Newsletter requests",
  signup: "Sign-up requests",
  ranking: "Ranking",
  map: "Map",
  categories: "Categories",
  calendar_view: "Calendar",
  picks: "3C Trix picks",
};
function Breakdown({
  title,
  rows,
  country = false,
}: {
  title: string;
  rows: Row[];
  country?: boolean;
}) {
  const max = Math.max(1, ...rows.map((x) => x.count));
  const region = new Intl.DisplayNames(["en"], { type: "region" });
  return (
    <section className="sa-panel">
      <h2>{title}</h2>
      {!rows.length ? (
        <p className="sa-muted">No activity yet.</p>
      ) : (
        <ol className="sa-bars">
          {rows.map((x) => (
            <li key={x.label}>
              <div>
                <span>
                  {country && /^[A-Z]{2}$/.test(x.label)
                    ? region.of(x.label)
                    : labels[x.label] || x.label || "Unknown"}
                </span>
                <b>{number(x.count)}</b>
              </div>
              {x.active !== undefined && <small>{number(x.active)} estimated daily visitors took action</small>}
              <div className="sa-bar" aria-hidden="true">
                <i style={{ width: `${(100 * x.count) / max}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
function TrafficChart({ rows }: { rows: Day[] }) {
  const max = Math.max(1, ...rows.map((d) => d.pageviews));
  return (
    <section className="sa-panel sa-traffic">
      <h2>Daily traffic</h2>
      <p className="sa-muted">
        <span className="sa-dot" /> Page views{" "}
        <span className="sa-dot sa-purple" /> Estimated visitors · UTC
      </p>
      <svg
        viewBox="0 0 900 190"
        role="img"
        aria-label="Daily page views and estimated daily visitors"
      >
        {[0, 1, 2, 3].map((i) => (
          <line
            key={i}
            x1="0"
            x2="900"
            y1={10 + i * 50}
            y2={10 + i * 50}
            stroke="#e1e3d9"
          />
        ))}
        {rows.map((d, i) => {
          const width = 900 / rows.length;
          return (
            <g key={d.day}>
              <title>
                {d.day}: {d.pageviews} page views, {d.visitors} estimated
                visitors
              </title>
              <rect
                x={i * width + width * 0.12}
                y={160 - (150 * d.pageviews) / max}
                width={width * 0.36}
                height={(150 * d.pageviews) / max}
                rx="2"
                fill="#4f886e"
              />
              <rect
                x={i * width + width * 0.52}
                y={160 - (150 * d.visitors) / max}
                width={width * 0.36}
                height={(150 * d.visitors) / max}
                rx="2"
                fill="#aa95d5"
              />
            </g>
          );
        })}
      </svg>
      <div className="sa-chart-dates">
        <span>{rows[0]?.day}</span>
        <span>{rows.at(-1)?.day}</span>
      </div>
    </section>
  );
}
export function SiteAnalyticsDashboard() {
  const { user, loading, openAccount } = useEventAccount();
  const [days, setDays] = useState(7),
    [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<Report | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setReport(null);
    setError("");
    if (!user) return;
    const controller = new AbortController();
    setBusy(true);
    void fetch("/api/analytics/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ days }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok)
          throw Error(d.error || "Analytics is temporarily unavailable.");
        return d;
      })
      .then(setReport)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [user, days, attempt]);
  const count = (action: string) =>
    report?.actions.find((x) => x.label === action)?.count || 0;
  return (
    <section className="sa-dashboard">
      <Link href="/events/account" className="sa-back">
        <ArrowLeft size={15} /> Your account
      </Link>
      <header className="sa-heading">
        <div>
          <span className="sa-kicker">
            <BarChart3 size={15} /> STUDIO / ANALYTICS
          </span>
          <h1>A little insight. Better decisions.</h1>
          <p>Website traffic and the events people explore.</p>
        </div>
        {user && (
          <div className="sa-controls">
            <label>
              Period
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              >
                <option value={1}>Today</option>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            </label>
            <button
              aria-label="Refresh analytics"
              disabled={busy}
              onClick={() => setAttempt((x) => x + 1)}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        )}
      </header>
      {loading ? (
        <p role="status">Checking your account…</p>
      ) : !user ? (
        <div className="sa-panel">
          <h2>For the studio owner.</h2>
          <p>Sign in with your 3C Trix owner account to see analytics.</p>
          <button className="ev-primary" onClick={() => openAccount("login")}>
            Sign in
          </button>
        </div>
      ) : null}
      {busy && <p role="status">Loading analytics…</p>}
      {error && (
        <p role="alert" className="sa-error">
          {error}
        </p>
      )}
      {report && (
        <>
          <div className="sa-stats">
            {[
              ["Estimated daily visitors (sum)", report.visitors],
              ["Visitors taking action (daily sum)", report.active || 0],
              ["Page views", report.pageviews],
              ["Website clicks", count("website")],
              ["Calendar actions", count("calendar")],
              ["Searches", count("search")],
            ].map(([label, value]) => (
              <div className="sa-stat" key={label}>
                <span>{label}</span>
                <strong>{number(Number(value))}</strong>
              </div>
            ))}
          </div>
          <p className="sa-note">
            Visitors are daily estimates, added across this period. Returning
            people can count again on another day or device. Taking action means
            saving, sharing, rating, opening an official site or using the calendar;
            this is not a monthly active-user count. Bots, opted-out
            browsers and private pages are excluded. Campaign actions use a
            same-day estimate after arrival, without tracking people across days.
          </p>
          {!report.startedAt && (
            <p className="sa-empty">
              Ready for your first visitors. Tracking starts with this release;
              historical visitor totals are unavailable.
            </p>
          )}
          <TrafficChart rows={report.daily} />
          <div className="sa-grid">
            <Breakdown title="Traffic sources (page views)" rows={report.sources} />
            <Breakdown title="Campaign arrivals & actions" rows={report.campaigns || []} />
            <Breakdown title="Devices (page views)" rows={report.devices} />
            <Breakdown title="Countries (page views)" rows={report.countries} country />
            <Breakdown title="Actions" rows={report.actions} />
          </div>
          <section className="sa-panel">
            <h2>Popular events</h2>
            {!report.events.length ? (
              <p className="sa-muted">Event activity will appear here.</p>
            ) : (
              <div className="sa-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Views</th>
                      <th>Website</th>
                      <th>Calendar</th>
                      <th>Saves</th>
                      <th>Ratings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.events.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <Link href={"/events/" + e.slug}>{e.name}</Link>
                        </td>
                        <td>{number(e.views)}</td>
                        <td>{number(e.clicks)}</td>
                        <td>{number(e.calendar)}</td>
                        <td>{number(e.saves)}</td>
                        <td>{number(e.ratings)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <div className="sa-grid">
            <Breakdown title="Popular pages" rows={report.pages} />
            <Breakdown
              title="Directory views"
              rows={report.views.map((x) => ({
                ...x,
                label: x.label === "calendar" ? "calendar_view" : x.label,
              }))}
            />
            <Breakdown title="Filters used" rows={report.filters} />
            <section className="sa-panel">
              <h2>What people search for</h2>
              {!report.searches.length ? (
                <p className="sa-muted">Searches will appear here.</p>
              ) : (
                <div className="sa-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Search</th>
                        <th>Searches</th>
                        <th>No results</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.searches.map((x) => (
                        <tr key={x.label}>
                          <td>{x.label}</td>
                          <td>{number(x.count)}</td>
                          <td>{number(x.empty || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
          <p className="sa-note">
            Updated{" "}
            {new Date(report.generatedAt).toLocaleString("en-GB", {
              timeZone: "UTC",
            })}{" "}
            UTC.{" "}
            {report.startedAt &&
              `Data available since ${new Date(report.startedAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}. `}
            Newsletter and sign-up counts are requests, not confirmed
            subscriptions or verified accounts. Data is retained for 90 days.
          </p>
        </>
      )}
    </section>
  );
}
