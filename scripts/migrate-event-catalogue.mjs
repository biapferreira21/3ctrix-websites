// Initial catalogue migration only. No emails, account changes or file overwrite.
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { importRow } from "../supabase/functions/trix-subscriptions/catalogue-model.mjs";
const canonical = (v) =>
  JSON.stringify(
    v === null || typeof v !== "object"
      ? v
      : Array.isArray(v)
        ? v.map((x) => JSON.parse(canonical(x)))
        : Object.fromEntries(
            Object.keys(v)
              .sort()
              .filter((k) => v[k] !== undefined)
              .map((k) => [k, JSON.parse(canonical(v[k]))]),
          ),
  );
const digest = (v) =>
  crypto.createHash("sha256").update(canonical(v)).digest("hex");
const read = async (p) => {
  try {
    return JSON.parse(await fs.readFile(p, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return {};
    throw e;
  }
};
const original = await read("public/events/catalogue.json");
if (!Array.isArray(original) || !original.length)
  throw Error("Missing source catalogue.");
const rows = original.map(importRow),
  audience = await read("src/content/events/social-audience.json");
const files = [
  "catalogue-meta.json",
  "deduplication.json",
  "details.json",
  "enrichment.json",
  "extracted-details.json",
  "import-report.json",
  "record-history.json",
  "social-audience.json",
  "internal-verification.json",
];
const sources = await Promise.all(
  files.map(async (name) => ({
    name,
    data: await read("src/content/events/" + name),
  })),
);
const sourceByName = Object.fromEntries(sources.map((s) => [s.name, s.data]));
const internal = original.map((e) => ({
  event_id: e.id,
  audience: audience[e.id] || {},
  source_metadata: Object.fromEntries(
    [
      "details.json",
      "enrichment.json",
      "extracted-details.json",
      "internal-verification.json",
    ].flatMap((name) =>
      sourceByName[name]?.[e.id] ? [[name, sourceByName[name][e.id]]] : [],
    ),
  ),
}));
const hash = digest({ rows, internal, sources });
if (
  new Set(rows.map((r) => r.id)).size !== rows.length ||
  new Set(rows.map((r) => r.slug)).size !== rows.length
)
  throw Error("Source IDs or permanent links are duplicated.");
console.log(
  JSON.stringify({
    events: rows.length,
    privateRecords: internal.length,
    sourceFiles: sources.length,
    digest: hash,
    mode: process.argv.includes("--apply") ? "apply" : "dry-run",
  }),
);
if (!process.argv.includes("--apply")) process.exit(0);
const endpoint = process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY,
  token = process.env.SUPABASE_SUBSCRIPTIONS_TOKEN;
if (!endpoint || !token) throw Error("Provide private gateway configuration.");
async function call(body) {
  const r = await fetch(endpoint + "/catalogue/seed", {
    method: "POST",
    headers: {
      "x-trix-subscription-key": token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ digest: hash, ...body }),
    signal: AbortSignal.timeout(60000),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Migration unavailable");
  return d;
}
await call({
  phase: "begin",
  expected: rows.length,
  manifest: {
    ...sourceByName["catalogue-meta.json"],
    sourceDigests: Object.fromEntries(
      sources.map((s) => [s.name, digest(s.data)]),
    ),
  },
});
for (let i = 0; i < rows.length; i += 200) {
  await call({
    phase: "batch",
    rows: rows.slice(i, i + 200),
    internal: internal.slice(i, i + 200),
  });
  console.log(JSON.stringify({ imported: Math.min(i + 200, rows.length) }));
}
for (const source of sources)
  await call({ phase: "sources", sources: [source] });
const saved = await call({ phase: "verify" });
function comparable(r) {
  const { created_at, revision, ...rest } = r;
  return { ...rest, updated_at: new Date(r.updated_at).toISOString() };
}
const expectedRows = rows
    .map(comparable)
    .sort((a, b) => a.id.localeCompare(b.id)),
  actualRows = saved.rows
    .map(comparable)
    .sort((a, b) => a.id.localeCompare(b.id));
if (digest(expectedRows) !== digest(actualRows))
  throw Error(
    "Stored event records do not match the source. Migration left incomplete.",
  );
if (
  digest([...internal].sort((a, b) => a.event_id.localeCompare(b.event_id))) !==
  digest(saved.internal.sort((a, b) => a.event_id.localeCompare(b.event_id)))
)
  throw Error("Private record verification failed.");
if (
  digest([...sources].sort((a, b) => a.name.localeCompare(b.name))) !==
  digest(saved.sources.sort((a, b) => a.name.localeCompare(b.name)))
)
  throw Error("Source snapshots do not match.");
console.log(JSON.stringify(await call({ phase: "complete" })));
