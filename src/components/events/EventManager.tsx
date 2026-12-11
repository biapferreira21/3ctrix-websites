"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Upload,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ArrowLeft,
  Save,
} from "lucide-react";
import { EventEditorialFields } from "./EventEditorialFields";
import { useEventAccount } from "./EventAccount";
import { categories, type DirectoryEvent } from "@/lib/events";
import { resolveEventLocation } from "@/lib/event-location";
import { readEventImport } from "@/lib/event-import";
import regions from "@/content/events/country-regions.json";
import "./event-manager.css";
type Managed = DirectoryEvent & {
  status: "draft" | "published" | "archived";
  revision: number;
};
type FormEvent = Partial<Managed> & {
  name: string;
  topics: string[];
  status: Managed["status"];
  latitude?: string;
  longitude?: string;
};
const coordinatesFor = (e: FormEvent) => {
  const a = e.latitude ?? e.coordinates?.[0]?.toString() ?? "",
    b = e.longitude ?? e.coordinates?.[1]?.toString() ?? "";
  return a && b ? [Number(a), Number(b)] : null;
};
const blank = (): FormEvent => ({
  name: "",
  description: "",
  city: "",
  country: "",
  countryCode: "",
  start: "",
  end: "",
  website: "",
  topics: ["Tech"],
  status: "draft",
  format: "In person",
  dateStatus: "provisional",
  details: {},
});
const countries = Object.keys(regions)
  .filter((c) => c !== "AN")
  .map((code) => ({
    code,
    name: new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
async function api(body: Record<string, unknown>) {
  const r = await fetch("/api/events/manage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const d = await r.json();
  if (!r.ok)
    throw Object.assign(Error(d.error || "Please try again."), {
      status: r.status,
    });
  return d;
}
export function EventManager() {
  const { user, loading, openAccount } = useEventAccount();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">(
      "checking",
    ),
    [events, setEvents] = useState<Managed[]>([]),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false),
    [editing, setEditing] = useState<FormEvent | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [importing, setImporting] = useState<Record<string, unknown>[] | null>(
      null,
    ),
    [importReport, setImportReport] = useState("");
  useEffect(() => {
    let active = true;
    if (!user) {
      setAccess("checking");
      return;
    }
    api({ action: "access" })
      .then(() => {
        if (active) setAccess("allowed");
      })
      .catch((e) => {
        if (active) {
          setAccess("denied");
          setError(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);
  const load = useCallback(async () => {
    if (access !== "allowed") return;
    setError("");
    try {
      const d = await api({ action: "list", search, status, page });
      setEvents(d.events);
      setMore(d.hasMore);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [access, search, status, page]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);
  async function save(nextStatus?: Managed["status"]) {
    if (!editing) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await api({
        action: "save",
        event: await resolveEventLocation({
          ...editing,
          coordinates: coordinatesFor(editing),
          status: nextStatus || editing.status,
        }),
      });
      setEditing(d.event);
      setMessage(
        d.event.status === "published"
          ? "Published. The public site updates within 15 seconds."
          : d.event.status === "archived"
            ? "Archived. This event is hidden from the public site."
            : "Draft saved.",
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function chooseFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    setImportReport("");
    setImporting(null);
    try {
      setImporting(await readEventImport(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importDrafts() {
    if (!importing) return;
    setBusy(true);
    setError("");
    let added = 0,
      duplicates = 0,
      failed = 0;
    const failures: string[] = [];
    try {
      for (let i = 0; i < importing.length; i += 25) {
        const d = await api({
          action: "import",
          events: await Promise.all(
            importing.slice(i, i + 25).map(resolveEventLocation),
          ),
        });
        for (const r of d.results) {
          if (r.status === "imported") added++;
          else if (r.status === "duplicate") duplicates++;
          else {
            failed++;
            if (failures.length < 5) failures.push(r.name + ": " + r.error);
          }
        }
        setImportReport(
          `${Math.min(i + 25, importing.length)} / ${importing.length} checked…`,
        );
      }
      setImportReport(
        `${added} ${added === 1 ? "draft" : "drafts"} added · ${duplicates} ${duplicates === 1 ? "duplicate" : "duplicates"} skipped · ${failed} ${failed === 1 ? "error" : "errors"}${failures.length ? " — " + failures.join("; ") : ""}`,
      );
      setImporting(null);
      setStatus("draft");
      setPage(0);
      await load();
    } catch (e) {
      setError(
        `${(e as Error).message} ${added} drafts were already saved; duplicates are skipped if you retry.`,
      );
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <section className="evm">
        <p role="status">Checking your account…</p>
      </section>
    );
  if (!user)
    return (
      <section className="evm">
        <h1>Manage events</h1>
        <p>Sign in with the studio owner’s account.</p>
        <button className="evm-primary" onClick={() => openAccount("login")}>
          Sign in
        </button>
      </section>
    );
  if (access === "checking")
    return (
      <section className="evm">
        <p role="status">Checking access…</p>
      </section>
    );
  if (access === "denied")
    return (
      <section className="evm">
        <h1>Private studio area</h1>
        <p>{error || "This account cannot manage the catalogue."}</p>
        <Link href="/events">Back to events</Link>
      </section>
    );
  const update = (key: string, value: unknown) =>
    setEditing((e) => (e ? { ...e, [key]: value } : e));
  const detail = (key: string, value: string) =>
    setEditing((e) =>
      e ? { ...e, details: { ...e.details, [key]: value } } : e,
    );
  return (
    <section className="evm">
      <div className="evm-heading">
        <div>
          <span className="evm-eyebrow">YOUR STUDIO / LIVE CATALOGUE</span>
          <h1>
            {editing
              ? editing.id
                ? "Edit event"
                : "New event"
              : "Manage events"}
          </h1>
        </div>
        <Link href="/events">
          View public site <ExternalLink size={15} />
        </Link>
      </div>
      {error && (
        <p role="alert" className="evm-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="evm-success">
          {message}
        </p>
      )}
      {editing ? (
        <>
          <button
            className="evm-back"
            onClick={() => {
              setEditing(null);
              setMessage("");
              setError("");
            }}
            disabled={busy}
          >
            <ArrowLeft size={16} /> All events
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="evm-form"
          >
            <label className="evm-wide">
              Event name
              <input
                required
                maxLength={300}
                value={editing.name}
                onChange={(e) => update("name", e.target.value)}
              />
            </label>
            <label className="evm-wide">
              Description
              <textarea
                rows={3}
                maxLength={5000}
                value={editing.description || ""}
                onChange={(e) => update("description", e.target.value)}
              />
              <small>Public content in English.</small>
            </label>
            <fieldset className="evm-wide">
              <legend>Categories</legend>
              <div className="evm-categories">
                {categories.map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-pressed={editing.topics.includes(c)}
                    onClick={() =>
                      update(
                        "topics",
                        editing.topics.includes(c)
                          ? editing.topics.filter((x) => x !== c)
                          : [...editing.topics, c],
                      )
                    }
                  >
                    {c}
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              Start date
              <input
                type="date"
                value={editing.start || ""}
                onChange={(e) => update("start", e.target.value)}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                min={editing.start || undefined}
                value={editing.end || ""}
                onChange={(e) => update("end", e.target.value)}
              />
            </label>
            <label>
              Date status
              <select
                value={
                  editing.start
                    ? (editing.dateStatus === "tba"
                        ? "provisional"
                        : editing.dateStatus) || "provisional"
                    : "tba"
                }
                disabled={!editing.start}
                onChange={(e) => update("dateStatus", e.target.value)}
              >
                {!editing.start && (
                  <option value="tba">Dates to be announced</option>
                )}
                <option value="confirmed">Confirmed</option>
                <option value="provisional">Provisional</option>
                <option value="unverified">Not verified</option>
              </select>
            </label>
            <label>
              Format
              <select
                aria-label="Format"
                value={editing.format || "To be confirmed"}
                onChange={(e) => update("format", e.target.value)}
              >
                {["In person", "Hybrid", "Online", "To be confirmed"].map(
                  (f) => (
                    <option key={f}>{f}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Country
              <select
                aria-label="Country"
                value={editing.countryCode || ""}
                onChange={(e) => {
                  const c = countries.find((c) => c.code === e.target.value);
                  setEditing((v) =>
                    v
                      ? {
                          ...v,
                          country: c?.name || "TBA",
                          countryCode: c?.code || "",
                          region:
                            (
                              {
                                EU: "Europe",
                                NA: "Americas",
                                SA: "Americas",
                                AS: "Asia",
                                AF: "Africa",
                                OC: "Oceania",
                              } as Record<string, string>
                            )[regions[c?.code as keyof typeof regions]] || "",
                          coordinates: null,
                          latitude: "",
                          longitude: "",
                        }
                      : v,
                  );
                }}
              >
                <option value="">To be announced</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              City
              <input
                value={editing.city || ""}
                maxLength={150}
                onChange={(e) =>
                  setEditing((v) =>
                    v
                      ? {
                          ...v,
                          city: e.target.value,
                          coordinates: null,
                          latitude: "",
                          longitude: "",
                        }
                      : v,
                  )
                }
              />
            </label>
            <label className="evm-wide">
              Official website
              <input
                type="url"
                maxLength={2000}
                value={editing.website || ""}
                onChange={(e) => update("website", e.target.value)}
              />
            </label>
            <details className="evm-wide evm-optional">
              <summary>Venue, tickets & map</summary>
              <div className="evm-form">
                <label>
                  Venue
                  <input
                    value={editing.details?.venueName || ""}
                    onChange={(e) => detail("venueName", e.target.value)}
                  />
                </label>
                <label>
                  Venue address
                  <input
                    value={editing.details?.venueAddress || ""}
                    onChange={(e) => detail("venueAddress", e.target.value)}
                  />
                </label>
                <label>
                  Tickets URL
                  <input
                    type="url"
                    value={editing.details?.ticketURL || ""}
                    onChange={(e) => detail("ticketURL", e.target.value)}
                  />
                </label>
                <label>
                  Programme URL
                  <input
                    type="url"
                    value={editing.details?.agendaURL || ""}
                    onChange={(e) => detail("agendaURL", e.target.value)}
                  />
                </label>
                <label>
                  Timezone
                  <input
                    placeholder="Europe/Lisbon"
                    value={editing.timeZone || ""}
                    onChange={(e) => update("timeZone", e.target.value)}
                  />
                </label>
                <label>
                  Listing review
                  <select
                    aria-label="Listing review"
                    value={editing.reviewStatus || "needs-review"}
                    onChange={(e) => update("reviewStatus", e.target.value)}
                  >
                    <option value="needs-review">Awaiting review</option>
                    <option value="reviewed">Source checked</option>
                  </select>
                </label>
                <label>
                  Latitude
                  <input
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    value={editing.latitude ?? editing.coordinates?.[0] ?? ""}
                    onChange={(e) => update("latitude", e.target.value)}
                  />
                </label>
                <label>
                  Longitude
                  <input
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    value={editing.longitude ?? editing.coordinates?.[1] ?? ""}
                    onChange={(e) => update("longitude", e.target.value)}
                  />
                </label>
                <label>
                  Map precision
                  <select
                    aria-label="Map precision"
                    value={editing.precision || "unlocated"}
                    onChange={(e) => update("precision", e.target.value)}
                  >
                    <option value="unlocated">Not located</option>
                    <option value="city">City reference point</option>
                    <option value="country">Country reference point</option>
                  </select>
                </label>
              </div>
            </details>
            <EventEditorialFields
              event={editing}
              onChange={(changes) =>
                setEditing((e) => (e ? { ...e, ...changes } : e))
              }
              onError={setError}
              onBusy={setBusy}
            />
            <div className="evm-actions evm-wide">
              <button className="evm-primary" disabled={busy} type="submit">
                <Save size={16} />
                {busy
                  ? "Saving…"
                  : "Save " +
                    (editing.status === "draft" ? "draft" : "changes")}
              </button>
              {editing.status !== "published" && (
                <button
                  type="button"
                  className="evm-publish"
                  disabled={busy}
                  onClick={() => void save("published")}
                >
                  Publish event
                </button>
              )}
              {editing.status === "published" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save("draft")}
                >
                  Move to draft
                </button>
              )}
              {editing.id && editing.status !== "archived" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save("archived")}
                >
                  Archive
                </button>
              )}
              {editing.id && editing.status === "published" && (
                <Link href={"/events/" + editing.slug} target="_blank">
                  Open event <ExternalLink size={14} />
                </Link>
              )}
            </div>
          </form>
        </>
      ) : (
        <>
          <div className="evm-tools">
            <input
              type="search"
              aria-label="Search catalogue"
              placeholder="Search by event name…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
            <select
              aria-label="Publication status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Every status</option>
              <option value="published">Published</option>
              <option value="draft">Drafts</option>
              <option value="archived">Archived</option>
            </select>
            <button
              className="evm-primary"
              onClick={() => {
                setEditing(blank());
                setMessage("");
                setError("");
              }}
            >
              <Plus size={16} /> New event
            </button>
          </div>
          <details className="evm-import">
            <summary>
              <Upload size={16} /> Import Excel or CSV
            </summary>
            <p>Imports become drafts. Duplicates are skipped.</p>
            <a
              download="3ctrix-events-template.csv"
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(
                  "Name,Description,Categories,City,Country,Country code,Start date,End date,Website,Format\nExample event,A short description,AI,Lisbon,Portugal,PT,2027-03-10,2027-03-11,https://example.com,In person\n",
                )
              }
            >
              Download template
            </a>
            <label className="evm-file">
              Choose file
              <input
                type="file"
                accept=".csv,.xlsx"
                disabled={busy}
                onChange={(e) => {
                  void chooseFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {importing && (
              <>
                <p>
                  {importing.length}{" "}
                  {importing.length === 1 ? "event" : "events"} ready for review
                </p>
                <ul>
                  {importing.slice(0, 5).map((e, i) => (
                    <li key={i}>
                      {String(e.name)} · {String(e.city)} ·{" "}
                      {String(e.start || "Dates TBA")}
                    </li>
                  ))}
                </ul>
                <button
                  className="evm-primary"
                  disabled={busy}
                  onClick={() => void importDrafts()}
                >
                  {busy
                    ? "Importing…"
                    : `Import ${importing.length} ${importing.length === 1 ? "draft" : "drafts"}`}
                </button>
              </>
            )}
            {importReport && <p role="status">{importReport}</p>}
          </details>
          <div className="evm-list">
            {events.map((e) => (
              <button
                key={e.id}
                onClick={() => {
                  setEditing(e);
                  setError("");
                  setMessage("");
                }}
              >
                <span>
                  <b>{e.name}</b>
                  <small>
                    {[e.city, e.country].filter(Boolean).join(", ")} ·{" "}
                    {e.start || "Dates TBA"}
                  </small>
                </span>
                <span className={"evm-status evm-" + e.status}>{e.status}</span>
              </button>
            ))}
          </div>
          {!events.length && <p>No events match this view.</p>}
          <div className="evm-pagination">
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>
            <span>Page {page + 1}</span>
            <button
              disabled={!more}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export function EventManagementLink() {
  const { user } = useEventAccount(),
    [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let active = true;
    setAllowed(false);
    if (user)
      api({ action: "access" })
        .then(() => {
          if (active) setAllowed(true);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);
  return allowed ? (
    <>
      <Link href="/events/manage">Manage events</Link>
      <Link href="/events/analytics">Analytics</Link>
    </>
  ) : null;
}
