// Run with Node 24 (type stripping). Personal data stays in memory; output is
// aggregate-only. No migration write is made without --apply.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
const privateLogs = mkdtempSync(
  path.join(os.tmpdir(), "trix-subscription-migration-"),
);
process.on("exit", () => rmSync(privateLogs, { recursive: true, force: true }));
import { subscriptionRow } from "../src/lib/event-subscriptions.ts";
const apply = process.argv.includes("--apply");
if (apply && process.env.SUBSCRIPTIONS_STORAGE !== "maintenance")
  throw Error("Pause subscription writes before applying the final snapshot.");
const run = (args) => {
  try {
    return execFileSync(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "kv",
        "key",
        ...args,
        "--binding",
        "EVENTS_STORE",
        "--remote",
      ],
      {
        encoding: "utf8",
        maxBuffer: 20_000_000,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          WRANGLER_LOG_PATH: path.join(privateLogs, "wrangler.log"),
        },
      },
    ).replace(/\u001b\[[0-9;]*m/g, "");
  } catch {
    throw Error(
      "Unable to read the Cloudflare source. Check CLI authentication and retry; no personal records are printed.",
    );
  }
};
const parse = (value) => {
  try {
    return JSON.parse(value);
  } catch {
    throw Error("Invalid source response. No personal records are printed.");
  }
};
const list = run(["list", "--prefix", "alert:"]);
const keys = parse(list.slice(list.search(/^\s*\[/m)));
const rows = [],
  counts = { pending: 0, active: 0, notified: 0 };
for (const key of keys) {
  const raw = run(["get", key.name, "--text"]);
  const start = raw.search(/^\s*\{/m);
  if (start < 0)
    throw Error(
      "A source record disappeared. Take a new snapshot while writes are paused.",
    );
  const record = parse(raw.slice(start));
  if (
    !["pending", "active", "notified"].includes(record.status) ||
    !key.expiration
  )
    throw Error("Unexpected legacy subscription state or missing expiry.");
  if (key.expiration * 1000 <= Date.now()) continue;
  const row = await subscriptionRow(
    record,
    new Date(key.expiration * 1000).toISOString(),
  );
  row.source = "legacy-kv";
  rows.push(row);
  counts[record.status]++;
}
console.log(
  JSON.stringify({
    source: "Cloudflare KV",
    records: rows.length,
    statuses: counts,
    mode: apply ? "apply" : "read-only inventory",
  }),
);
if (apply) {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key)
    throw Error("Provide server-side Supabase configuration securely.");
  const base = new URL(url);
  if (base.protocol !== "https:" || base.username || base.password)
    throw Error("Invalid Supabase endpoint.");
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (key.split(".").length === 3) headers.Authorization = "Bearer " + key;
  async function readAll(table, select) {
    const result = [];
    for (let offset = 0; ; offset += 500) {
      const target = new URL("/rest/v1/" + table, base);
      target.searchParams.set("select", select);
      target.searchParams.set("order", "id.asc");
      target.searchParams.set("offset", String(offset));
      target.searchParams.set("limit", "500");
      const response = await fetch(target, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error("Cannot validate the migration target.");
      const batch = parse(await response.text());
      result.push(...batch);
      if (batch.length < 500) return result;
    }
  }
  const migrationId = "cloudflare-kv-v1";
  const ledger = (await readAll("trix_subscription_migrations", "*")).find(
    (r) => r.id === migrationId,
  );
  if (ledger?.completed_at)
    throw Error(
      "This snapshot migration is complete. Refusing to replay legacy data or restore unsubscribed people.",
    );
  rows.sort((a, b) => a.id.localeCompare(b.id));
  const digest = createHash("sha256")
    .update(JSON.stringify(rows))
    .digest("hex");
  if (ledger && ledger.source_digest !== digest)
    throw Error(
      "The source changed after migration started. Keep writes paused and review before continuing.",
    );
  if (!ledger) {
    const started = await fetch(
      new URL("/rest/v1/trix_subscription_migrations", base),
      {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({
          id: migrationId,
          source_digest: digest,
          records: rows.length,
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!started.ok) throw Error("Cannot create the migration guard.");
  }
  // Only an incomplete migration of this exact frozen source can be resumed.
  const existing = await readAll(
    "trix_event_subscriptions",
    "id,source,status,email_event_hash",
  );
  if (
    existing.some(
      (e) =>
        e.source !== "legacy-kv" ||
        !rows.some(
          (r) =>
            r.id === e.id &&
            r.status === e.status &&
            r.email_event_hash === e.email_event_hash,
        ),
    )
  )
    throw Error(
      "Target contains other or changed data; review before migration.",
    );
  for (let offset = 0; offset < rows.length; offset += 100) {
    const response = await fetch(
      new URL("/rest/v1/trix_event_subscriptions?on_conflict=id", base),
      {
        method: "POST",
        headers: {
          ...headers,
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(rows.slice(offset, offset + 100)),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok)
      throw Error("Migration batch failed; the KV source is unchanged.");
  }
  const imported = await readAll("trix_event_subscriptions", "*");
  if (
    imported.length !== rows.length ||
    rows.some((r) => {
      const target = imported.find((t) => t.id === r.id);
      return (
        !target ||
        [
          "email",
          "event_id",
          "status",
          "unsubscribe_hash",
          "unsubscribe_token",
          "confirmation_hash",
          "email_event_hash",
        ].some((k) => target[k] !== r[k]) ||
        new Date(target.expires_at).getTime() !==
          new Date(r.expires_at).getTime()
      );
    })
  )
    throw Error(
      "Imported data verification failed; keep writes paused and investigate.",
    );
  const completed = await fetch(
    new URL(
      "/rest/v1/trix_subscription_migrations?id=eq." +
        migrationId +
        "&completed_at=is.null",
      base,
    ),
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ completed_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!completed.ok)
    throw Error(
      "Cannot finalise the migration guard. Keep writes paused and investigate.",
    );
  console.log(
    "Verified migration. Existing confirmation/unsubscribe tokens and expiry dates are preserved. No emails sent. No KV records deleted.",
  );
}
