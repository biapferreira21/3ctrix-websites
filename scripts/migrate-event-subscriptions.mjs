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
const cleanup = process.argv.includes("--cleanup");
if (apply && cleanup) throw Error("Choose migration or cleanup, not both.");
if (cleanup && process.env.SUBSCRIPTIONS_STORAGE !== "supabase")
  throw Error(
    "Activate the database before removing legacy subscription copies.",
  );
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
rows.sort((a, b) => a.id.localeCompare(b.id));
const digest = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
const expectedDigest = process.env.SUBSCRIPTIONS_MIGRATION_DIGEST;
if (apply && expectedDigest && digest !== expectedDigest)
  throw Error(
    "The source changed after the stable inventory. Keep writes paused and take a new snapshot.",
  );
console.log(
  JSON.stringify({
    source: "Cloudflare KV",
    records: rows.length,
    digest,
    statuses: counts,
    mode: apply ? "apply" : cleanup ? "cleanup" : "read-only inventory",
  }),
);
if (apply || cleanup) {
  const gateway = !!process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY;
  const url = gateway
    ? process.env.SUPABASE_SUBSCRIPTIONS_GATEWAY
    : process.env.SUPABASE_URL;
  const key = gateway
    ? process.env.SUPABASE_SUBSCRIPTIONS_TOKEN
    : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw Error("Provide server-side Supabase configuration securely.");
  const base = new URL(url);
  if (base.protocol !== "https:" || base.username || base.password)
    throw Error("Invalid Supabase endpoint.");
  const headers = {
    [gateway ? "x-trix-subscription-key" : "apikey"]: key,
    "Content-Type": "application/json",
  };
  if (!gateway && key.split(".").length === 3)
    headers.Authorization = "Bearer " + key;
  const targetUrl = (resource) =>
    gateway
      ? new URL(base.href.replace(/\/$/, "") + "/" + resource)
      : new URL("/rest/v1/" + resource, base);
  async function readAll(table, select) {
    const result = [];
    for (let offset = 0; ; offset += 500) {
      const target = targetUrl(table);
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
  if (cleanup) {
    if (
      !ledger?.completed_at ||
      ledger.source_digest !== digest ||
      ledger.records !== rows.length
    )
      throw Error(
        "Cleanup requires the completed, verified migration of this exact KV snapshot.",
      );
    let removed = 0;
    for (const row of rows) {
      for (const name of [
        "alert:" + row.id,
        "email-event:" + row.email_event_hash,
        "confirm:" + row.confirmation_hash,
        "unsubscribe:" + row.unsubscribe_hash,
      ]) {
        run(["delete", name]);
        removed++;
      }
    }
    console.log(
      JSON.stringify({
        cleanup: "verified legacy subscription keys only",
        removed,
        emailsSent: 0,
      }),
    );
  } else {
    if (ledger?.completed_at)
      throw Error(
        "This snapshot migration is complete. Refusing to replay legacy data or restore unsubscribed people.",
      );
    if (ledger && ledger.source_digest !== digest)
      throw Error(
        "The source changed after migration started. Keep writes paused and review before continuing.",
      );
    if (!ledger) {
      const started = await fetch(targetUrl("trix_subscription_migrations"), {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({
          id: migrationId,
          source_digest: digest,
          records: rows.length,
        }),
        signal: AbortSignal.timeout(15000),
      });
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
        targetUrl("trix_event_subscriptions?on_conflict=id"),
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
      targetUrl(
        "trix_subscription_migrations?id=eq." +
          migrationId +
          "&completed_at=is.null",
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
}
