import {
  eventRow,
  publicEvent,
  slugifyEvent,
  editorialFields,
} from "./catalogue-model.mjs";
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function catalogueGateway(
  request,
  path,
  { projectUrl, projectKey, transport = fetch },
) {
  const headers = { apikey: projectKey, "Content-Type": "application/json" };
  if (projectKey.split(".").length === 3)
    headers.Authorization = "Bearer " + projectKey;
  async function rest(resource, method = "GET", body, prefer) {
    const r = await transport(new URL("/rest/v1/" + resource, projectUrl), {
      method,
      headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    const raw = await r.text();
    const value = raw ? JSON.parse(raw) : null;
    if (!r.ok) {
      const e = Error(
        value?.code === "23505"
          ? "This event already exists."
          : value?.code === "40001"
            ? "This event changed. Reload it before saving."
            : "The catalogue request could not be completed.",
      );
      e.status = ["23505", "40001"].includes(value?.code)
        ? 409
        : r.status >= 500
          ? 503
          : 422;
      throw e;
    }
    return value;
  }
  const managedEvent = (r) => ({
    ...publicEvent(r),
    editorial: editorialFields(r.data?.editorial, true),
    status: r.status,
    revision: r.revision,
  });
  const query = (values) => new URLSearchParams(values).toString();
  async function all(table) {
    let rows = [];
    for (let offset = 0; ; offset += 500) {
      const batch = await rest(
        table +
          "?" +
          query({
            order:
              table === "trix_event_internal"
                ? "event_id.asc"
                : table === "trix_event_catalogue_sources"
                  ? "name.asc"
                  : "id.asc",
            limit: "500",
            offset: String(offset),
          }),
      );
      rows.push(...batch);
      if (batch.length < 500) return rows;
      if (rows.length > 100000) throw Error("catalogue-too-large");
    }
  }
  async function published() {
    const s = await rest("rpc/trix_read_event_catalogue", "POST", {});
    if (!s?.ready) {
      const e = Error(
        "The catalogue is being prepared. Please try again shortly.",
      );
      e.status = 503;
      throw e;
    }
    const events = s.rows.map(publicEvent);
    return {
      events,
      metadata: {
        total: events.length,
        snapshotAt: s.snapshotAt,
        updatedAt: s.updatedAt.slice(0, 10),
        revision: s.revision,
        sourceRecords: events.length,
        origins: {},
        measured: events.filter((e) => e.reachIndex.signals > 0).length,
        sha256: String(s.revision),
      },
    };
  }
  try {
    if (path === "catalogue" && request.method === "GET")
      return reply(await published());
    if (request.method !== "POST")
      return reply({ error: "Method not allowed." }, 405);
    const raw = await request.text();
    if (raw.length > 1048576)
      return reply({ error: "Import up to 50 events at a time." }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ error: "Invalid request." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      return reply({ error: "Invalid request." }, 400);
    if (path === "catalogue/seed") {
      const ledger = (
        await rest("trix_event_catalogue_imports?id=eq.1&limit=1")
      )[0];
      if (ledger?.completed_at)
        return reply(
          {
            error:
              "The initial catalogue migration is complete. Use event management for changes.",
          },
          409,
        );
      if (!/^[a-f0-9]{64}$/.test(body.digest || ""))
        return reply({ error: "Invalid migration digest." }, 422);
      if (ledger && ledger.digest !== body.digest)
        return reply(
          { error: "A different migration is already in progress." },
          409,
        );
      if (body.phase === "begin") {
        if (!ledger) {
          if ((await rest("trix_events?select=id&limit=1")).length)
            return reply({ error: "The catalogue is not empty." }, 409);
          await rest(
            "trix_event_catalogue_imports",
            "POST",
            {
              id: 1,
              digest: body.digest,
              expected: body.expected,
              manifest: body.manifest || {},
            },
            "return=minimal",
          );
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(body.manifest?.snapshotAt || ""))
          await rest(
            "trix_event_catalogue_state?id=eq.1",
            "PATCH",
            { snapshot_at: body.manifest.snapshotAt },
            "return=minimal",
          );
        return reply({ ready: true });
      }
      if (!ledger) return reply({ error: "Begin the migration first." }, 409);
      if (body.phase === "batch") {
        if (
          !Array.isArray(body.rows) ||
          body.rows.length > 200 ||
          !Array.isArray(body.internal) ||
          body.internal.length !== body.rows.length
        )
          return reply({ error: "Invalid batch." }, 422);
        await rest(
          "trix_events?on_conflict=id",
          "POST",
          body.rows,
          "resolution=ignore-duplicates,return=minimal",
        );
        await rest(
          "trix_event_internal?on_conflict=event_id",
          "POST",
          body.internal,
          "resolution=ignore-duplicates,return=minimal",
        );
        return reply({ saved: body.rows.length });
      }
      if (body.phase === "sources") {
        if (!Array.isArray(body.sources) || body.sources.length > 10)
          return reply({ error: "Invalid sources." }, 422);
        await rest(
          "trix_event_catalogue_sources?on_conflict=name",
          "POST",
          body.sources,
          "resolution=ignore-duplicates,return=minimal",
        );
        return reply({ saved: body.sources.length });
      }
      if (body.phase === "verify")
        return reply({
          rows: await all("trix_events"),
          internal: await all("trix_event_internal"),
          sources: await all("trix_event_catalogue_sources"),
        });
      if (body.phase === "complete") {
        const rows = await all("trix_events"),
          internal = await all("trix_event_internal");
        if (
          rows.length !== ledger.expected ||
          internal.length !== ledger.expected
        )
          return reply({ error: "Migration counts do not match." }, 409);
        await rest(
          "trix_event_catalogue_imports?id=eq.1&completed_at=is.null",
          "PATCH",
          { completed_at: new Date().toISOString() },
          "return=minimal",
        );
        return reply({ completed: true, count: rows.length });
      }
      return reply({ error: "Unknown migration step." }, 422);
    }
    if (path !== "catalogue/manage") return reply({ error: "Not found." }, 404);
    if (typeof body.access_token !== "string")
      return reply({ error: "Sign in to manage events." }, 401);
    const auth = await transport(new URL("/auth/v1/user", projectUrl), {
      headers: { ...headers, Authorization: "Bearer " + body.access_token },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok) return reply({ error: "Sign in to manage events." }, 401);
    const user = await auth.json();
    if (!user.id || !user.email_confirmed_at)
      return reply({ error: "Confirm your email first." }, 401);
    if (
      !(
        await rest(
          "trix_event_admins?" +
            query({ user_id: "eq." + user.id, select: "user_id", limit: "1" }),
        )
      ).length
    )
      return reply(
        { error: "Event management is restricted to the studio owner." },
        403,
      );
    const action = body.action;
    if (action === "access") return reply({ allowed: true });
    if (action === "uploadLogo") {
      const id = typeof body.eventId === "string" ? body.eventId : "";
      if (
        !/^[a-zA-Z0-9._-]{1,100}$/.test(id) ||
        !(
          await rest(
            "trix_events?" +
              query({ id: "eq." + id, select: "id", limit: "1" }),
          )
        ).length
      )
        return reply({ error: "Save the event before uploading a logo." }, 422);
      if (
        typeof body.image !== "string" ||
        body.image.length > 120000 ||
        !/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(body.image)
      )
        return reply({ error: "Upload a small WebP logo." }, 422);
      let bytes;
      try {
        bytes = Uint8Array.from(atob(body.image.split(",")[1]), (c) =>
          c.charCodeAt(0),
        );
      } catch {
        return reply({ error: "Invalid logo." }, 422);
      }
      if (
        bytes.length > 80000 ||
        bytes.length < 12 ||
        new TextDecoder().decode(bytes.slice(0, 4)) !== "RIFF" ||
        new TextDecoder().decode(bytes.slice(8, 12)) !== "WEBP"
      )
        return reply({ error: "Use a WebP logo smaller than 80 KB." }, 422);
      const bucket = await transport(
        new URL("/storage/v1/bucket/event-logos", projectUrl),
        { headers, signal: AbortSignal.timeout(10000) },
      );
      if (bucket.status === 404) {
        const created = await transport(
          new URL("/storage/v1/bucket", projectUrl),
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              id: "event-logos",
              name: "event-logos",
              public: true,
              file_size_limit: 80000,
              allowed_mime_types: ["image/webp"],
            }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (!created.ok && created.status !== 409)
          throw Error("storage-unavailable");
      } else if (!bucket.ok) throw Error("storage-unavailable");
      else if (!(await bucket.json()).public)
        return reply(
          {
            error:
              "The event-logos bucket is private. Make only that logo bucket public in Supabase before uploading.",
          },
          422,
        );
      const key = id + "/" + crypto.randomUUID() + ".webp";
      const uploaded = await transport(
        new URL("/storage/v1/object/event-logos/" + key, projectUrl),
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "image/webp",
            "cache-control": "max-age=31536000",
            "x-upsert": "false",
          },
          body: bytes,
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!uploaded.ok) throw Error("storage-unavailable");
      return reply({
        logoURL: new URL(
          "/storage/v1/object/public/event-logos/" + key,
          projectUrl,
        ).href,
        bytes: bytes.length,
      });
    }
    if (action === "list") {
      const params = {
        order: "updated_at.desc,id.asc",
        offset: String(Math.max(0, Math.floor(Number(body.page) || 0)) * 50),
        limit: "51",
      };
      if (["draft", "published", "archived"].includes(body.status))
        params.status = "eq." + body.status;
      const search = String(body.search || "")
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .trim()
        .slice(0, 100);
      if (search) params.name = "ilike.*" + search + "*";
      const rows = await rest("trix_events?" + query(params));
      return reply({
        events: rows.slice(0, 50).map(managedEvent),
        hasMore: rows.length > 50,
      });
    }
    async function save(input) {
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        const e = Error("Please check the event.");
        e.status = 422;
        throw e;
      }
      let previous;
      if (input.id) {
        if (typeof input.id !== "string" || input.id.length > 100)
          throw Error("Invalid event ID.");
        previous = (
          await rest(
            "trix_events?" + query({ id: "eq." + input.id, limit: "1" }),
          )
        )[0];
        if (!previous) {
          const e = Error("Event not found.");
          e.status = 404;
          throw e;
        }
      }
      let row;
      try {
        row = eventRow(input, previous);
      } catch (e) {
        e.status = 422;
        throw e;
      }
      if (
        !previous &&
        (
          await rest(
            "trix_events?" +
              query({ slug: "eq." + row.slug, select: "id", limit: "1" }),
          )
        ).length
      ) {
        row.slug =
          row.slug.slice(0, 140) +
          "-" +
          (slugifyEvent(row.city).slice(0, 20) || "edition") +
          "-" +
          row.id.slice(-6);
      }
      const saved = await rest("rpc/trix_save_catalogue_event", "POST", {
        p_user: user.id,
        p_record: row,
        p_revision: Math.max(0, Math.floor(Number(input.revision) || 0)),
      });
      return managedEvent(saved);
    }
    if (action === "save") return reply({ event: await save(body.event) });
    if (action === "import") {
      if (!Array.isArray(body.events) || body.events.length > 50)
        return reply({ error: "Import up to 50 events at a time." }, 422);
      const results = [];
      for (const event of body.events) {
        try {
          const saved = await save({
            ...event,
            id: undefined,
            status: "draft",
          });
          results.push({ name: saved.name, id: saved.id, status: "imported" });
        } catch (e) {
          results.push({
            name: String(event?.name || ""),
            status: e.status === 409 ? "duplicate" : "error",
            error: e.message,
          });
        }
      }
      return reply({ results });
    }
    return reply({ error: "Unknown management action." }, 422);
  } catch (e) {
    return reply(
      {
        error: e.status
          ? e.message
          : "The catalogue is temporarily unavailable.",
      },
      e.status || 503,
    );
  }
}
