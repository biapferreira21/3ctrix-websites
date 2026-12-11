"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Check, Trash2, Users } from "lucide-react";
import { useEventAccount } from "./EventAccount";
import { EventShare } from "./EventShare";
import { trackSiteAction } from "@/lib/site-analytics.client";
import { dateLabel, eventPath, type DirectoryEvent } from "@/lib/events";
type PlanEvent = Pick<
  DirectoryEvent,
  "id" | "slug" | "name" | "city" | "country" | "start" | "end" | "topics"
>;
type Plan = {
  eventIds?: string[];
  events: PlanEvent[];
  shareURL?: string | null;
  shared?: boolean;
  title: string;
};
export const planChanged = "3ctrix:plan-changed";
async function changePlan(action: string, eventId?: string): Promise<Plan> {
  const r = await fetch("/api/events/plans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, eventId }),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Please try again.");
  if (action === "add") trackSiteAction("save", { eventId });
  window.dispatchEvent(new CustomEvent(planChanged, { detail: data }));
  return data;
}
export function SaveEventButton({ eventId }: { eventId: string }) {
  const { user, loading, openAccount } = useEventAccount();
  const [saved, setSaved] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [pending, setPending] = useState(false);
  useEffect(() => {
    setSaved(false);
    if (!user?.id) return;
    const controller = new AbortController();
    void fetch("/api/events/plans", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (r.ok) setSaved((await r.json()).eventIds.includes(eventId));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [eventId, user?.id]);
  useEffect(() => {
    const update = (e: Event) =>
      setSaved(
        (e as CustomEvent<Plan>).detail.eventIds?.includes(eventId) || false,
      );
    window.addEventListener(planChanged, update);
    return () => window.removeEventListener(planChanged, update);
  }, [eventId]);
  const save = useCallback(async () => {
    if (!user) {
      setPending(true);
      openAccount("login");
      return;
    }
    if (!user.profileComplete) {
      openAccount("profile");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const data = await changePlan(saved ? "remove" : "add", eventId);
      setSaved(data.eventIds?.includes(eventId) || false);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [user, openAccount, saved, eventId]);
  useEffect(() => {
    if (pending && user?.profileComplete) {
      setPending(false);
      void save();
    }
  }, [pending, user?.id, user?.profileComplete, save]);
  return (
    <div className="ev-save-event">
      <button
        type="button"
        disabled={busy || loading}
        onClick={() => void save()}
        aria-pressed={saved}
      >
        {saved ? <Check size={15} /> : <Bookmark size={15} />}{" "}
        {busy ? "Saving…" : saved ? "Saved to my plan" : "Save to my plan"}
      </button>
      {message && <span role="alert">{message}</span>}
    </div>
  );
}
export function EventPlansPage() {
  const { user, loading, openAccount } = useEventAccount();
  const [share, setShare] = useState<string | null | undefined>(undefined),
    [plan, setPlan] = useState<Plan | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(
    () => setShare(new URLSearchParams(location.search).get("share")),
    [],
  );
  useEffect(() => {
    setPlan(null);
    setError("");
    if (share === undefined || (!share && !user?.id)) return;
    const c = new AbortController();
    void fetch(
      "/api/events/plans" +
        (share ? "?share=" + encodeURIComponent(share) : ""),
      { cache: "no-store", signal: c.signal },
    )
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        setPlan(data);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => c.abort();
  }, [share, user?.id]);
  async function change(action: string, eventId?: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await changePlan(action, eventId);
      setPlan(data);
      setMessage(
        action === "publish"
          ? "Your shared snapshot is ready. Anyone with the link can see these events."
          : action === "revoke"
            ? "Sharing stopped. The old link no longer works."
            : "",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ev-plan-page">
      <span className="ev-community-kicker">
        <Users size={15} />
        GOOD PLANS, GOOD COMPANY
      </span>
      <h1>{share ? "Let’s make a plan." : "Your event plan."}</h1>
      <p>
        {share
          ? "A few events to explore together."
          : "Save the events you like. Share a snapshot when you are ready."}
      </p>
      {error && <p role="alert">{error}</p>}
      {loading && !share ? (
        <p>Opening your plan…</p>
      ) : !share && !user ? (
        <div className="ev-plan-empty">
          <Bookmark size={28} />
          <p>Sign in to save events and make plans with friends.</p>
          <button className="ev-primary" onClick={() => openAccount("login")}>
            Sign in
          </button>
          <button onClick={() => openAccount("signup")}>Create account</button>
        </div>
      ) : !plan && !error ? (
        <p>Loading events…</p>
      ) : plan ? (
        <>
          <div className="ev-plan-toolbar">
            <Link href="/events">Explore events →</Link>
            {!share && plan.events.length > 0 && (
              <button
                className="ev-primary"
                disabled={busy}
                onClick={() => void change("publish")}
              >
                {plan.shareURL ? "Update shared snapshot" : "Share my plan"}
              </button>
            )}
            {share && (
              <EventShare
                url={"https://3ctrix.com/events/plans?share=" + share}
                label="Share plan"
                text="Here are a few events we could explore together."
              />
            )}
          </div>
          {message && (
            <p className="ev-plan-message" role="status">
              {message}
            </p>
          )}
          {!share && plan.shareURL && (
            <div className="ev-plan-share">
              <EventShare
                url={plan.shareURL}
                label="Send plan to friends"
                text="Here are a few events we could explore together."
              />
              <button disabled={busy} onClick={() => void change("revoke")}>
                Stop sharing
              </button>
              <small>
                New saved events stay private until you update the snapshot.
              </small>
            </div>
          )}
          {plan.events.length ? (
            <div className="ev-plan-list">
              {plan.events.map((e, i) => (
                <article
                  key={e.id}
                  className={["lilac", "mint", "gold", "rose"][i % 4]}
                >
                  <Link href={eventPath(e)}>
                    <span>{e.topics.join(" · ")}</span>
                    <h2>{e.name}</h2>
                    <p>{[e.city, e.country].filter(Boolean).join(", ")}</p>
                    <strong>{dateLabel(e)}</strong>
                  </Link>
                  {!share && (
                    <button
                      type="button"
                      aria-label={"Remove " + e.name + " from plan"}
                      disabled={busy}
                      onClick={() => void change("remove", e.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="ev-plan-empty">
              <Bookmark size={30} />
              <h2>A little room for possibility.</h2>
              <p>Choose “Save to my plan” on any event.</p>
              <Link className="ev-primary" href="/events">
                Find an event
              </Link>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
