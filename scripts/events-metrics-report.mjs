import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
const day = process.argv[2] || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
  throw Error("Use an ISO date, for example 2026-12-10.");
const result = execFileSync(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "kv",
    "key",
    "list",
    "--binding",
    "EVENTS_STORE",
    "--remote",
    "--prefix",
    "metric:" + day + ":",
  ],
  { encoding: "utf8", maxBuffer: 20_000_000 },
);
const clean = result.replace(/\u001b\[[0-9;]*m/g, "");
const start = clean.search(/^\s*\[/m);
if (start < 0) throw Error("No JSON report returned by Wrangler.");
const entries = JSON.parse(clean.slice(start));
const catalogue = JSON.parse(
    await fs.readFile("public/events/catalogue.json", "utf8"),
  ),
  byId = new Map(catalogue.map((e) => [e.id, e]));
const actions = { website: 0, calendar: 0, search_empty: 0 },
  events = new Map(),
  queries = new Map();
for (const key of entries) {
  const m = key.metadata;
  if (!m || !(m.action in actions)) continue;
  actions[m.action]++;
  if (m.eventId) {
    const row = events.get(m.eventId) || {
      id: m.eventId,
      name: byId.get(m.eventId)?.name || m.eventId,
      url: "https://3ctrix.com/events/" + (byId.get(m.eventId)?.slug || ""),
      website: 0,
      calendar: 0,
    };
    row[m.action]++;
    events.set(m.eventId, row);
  }
  if (m.action === "search_empty")
    queries.set(m.query, (queries.get(m.query) || 0) + 1);
}
process.stdout.write(
  JSON.stringify(
    {
      dateUTC: day,
      actions,
      events: [...events.values()].sort(
        (a, b) => b.website + b.calendar - (a.website + a.calendar),
      ),
      emptySearches: [...queries]
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count),
    },
    null,
    2,
  ) + "\n",
);
