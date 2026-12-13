"use client";
import { trackSiteAction } from "@/lib/site-analytics.client";
import { readEventRatings } from "@/lib/event-ratings.client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import {
  ratingQuestions,
  ratingSubject,
  type OwnRating,
  type RatingScores,
  type RatingSummary,
} from "@/lib/event-ratings";
import type { DirectoryEvent } from "@/lib/events";
import { ratingChanged } from "./useEventRatings";
import { useEventAccount } from "./EventAccount";
export function EventRatings({
  event,
  onSummary,
}: {
  event: DirectoryEvent;
  onSummary?: (summary: RatingSummary | null) => void;
}) {
  const [summary, setSummary] = useState<RatingSummary | null>(null);
  const [mine, setMine] = useState<OwnRating | null>(null);
  const [scores, setScores] = useState<RatingScores>({});
  const [attended, setAttended] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const account = useEventAccount();
  const [wantsRate, setWantsRate] = useState(false);
  useEffect(() => {
    if (account.loading) return;
    setReady(false);
    setError(false);
    setMessage("");
    setSummary(null);
    onSummary?.(null);
    setMine(null);
    setScores({});
    setAttended(false);
    setOpen(false);
    const controller = new AbortController();
    void readEventRatings(event.id, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setError(false);
        setMessage("");
        setSummary(data.summary);
        setMine(data.mine);
        if (data.mine) {
          setScores(data.mine.scores);
          setAttended(true);
        }
        onSummary?.(data.summary);
        setReady(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage("Ratings are temporarily unavailable.");
          setError(true);
        }
      });
    return () => controller.abort();
  }, [event.id, onSummary, attempt, account.user?.id, account.loading]);
  useEffect(() => {
    if (ready || !error) return;
    const retry = () => setAttempt((a) => a + 1);
    const visible = () => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [ready, error]);
  useEffect(() => {
    if (wantsRate && account.user?.profileComplete && ready) {
      setOpen(true);
      setWantsRate(false);
    }
  }, [wantsRate, account.user?.profileComplete, ready]);
  const count = ratingQuestions.filter(
    (q) => typeof scores[q.key] === "number",
  ).length;
  const question = ratingQuestions[active];
  const apply = (data: {
    summary: RatingSummary | null;
    mine: OwnRating | null;
  }) => {
    setSummary(data.summary);
    setMine(data.mine);
    onSummary?.(data.summary);
    window.dispatchEvent(
      new CustomEvent(ratingChanged, {
        detail: { subject: ratingSubject(event), summary: data.summary },
      }),
    );
  };
  async function save(remove = false) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/events/ratings", {
        method: remove ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          eventId: event.id,
          ...(remove ? {} : { scores, attended }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Please try again.");
      if (!remove) trackSiteAction("rating", { eventId: event.id });
      apply(data);
      setError(false);
      setMessage(remove ? "Rating removed." : "Ratings saved. Thank you!");
      setOpen(false);
      if (remove) {
        setScores({});
        setAttended(false);
      }
    } catch (e) {
      setError(true);
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ev-community" aria-labelledby="ev-community-title">
      <div className="ev-community-heading">
        <div>
          <span className="ev-community-kicker">
            <Sparkles size={14} /> COMMUNITY
          </span>
          <h2 id="ev-community-title">Been there? How was it?</h2>
          {summary ? (
            <p>
              <strong>
                {summary.mean.toFixed(1)}
                <small>/10</small>
              </strong>{" "}
              · {summary.count} {summary.count === 1 ? "rating" : "ratings"}
            </p>
          ) : (
            <p>
              {ready
                ? "Be the first to rate this event."
                : error
                  ? "Ratings unavailable."
                  : "Loading ratings…"}
            </p>
          )}
        </div>
        <button
          type="button"
          className="ev-rating-open"
          disabled={!ready && !error}
          aria-expanded={open}
          onClick={() => {
            if (!ready) {
              setError(false);
              setMessage("");
              setAttempt((a) => a + 1);
              return;
            }
            if (!account.user || !account.user.profileComplete) {
              setWantsRate(true);
              account.openAccount(account.user ? "profile" : "login");
              return;
            }
            setOpen(!open);
            setMessage("");
          }}
        >
          {!ready && error
            ? "Retry"
            : open
              ? "Close"
              : mine
                ? "Your ratings"
                : account.user
                  ? "Rate this event"
                  : "Sign in to rate"}
          <Sparkles size={16} />
        </button>
      </div>
      {summary && !open && (
        <div className="ev-community-breakdown">
          {ratingQuestions
            .filter((q) => summary.dimensions[q.key]?.count)
            .map((q) => (
              <span className={"ev-rating-pill " + q.color} key={q.key}>
                {q.label}
                <b>{summary.dimensions[q.key]!.mean.toFixed(1)}</b>
              </span>
            ))}
        </div>
      )}
      {open && (
        <form
          className="ev-rating-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="ev-rating-progress">
            <span>
              {count} of {ratingQuestions.length} rated
            </span>
            <span>0–10</span>
          </div>
          <p className="ev-rating-hint">
            Rate at least 3 areas. Skip anything you did not experience.
          </p>
          <div className="ev-rating-topics" aria-label="Rating areas">
            {ratingQuestions.map((q, i) => (
              <button
                key={q.key}
                type="button"
                className={
                  "ev-rating-topic " + q.color + (active === i ? " active" : "")
                }
                aria-pressed={active === i}
                onClick={() => setActive(i)}
              >
                {q.label}
                <b>
                  {typeof scores[q.key] === "number" ? (
                    <>
                      {scores[q.key]} <Check size={12} />
                    </>
                  ) : (
                    "·"
                  )}
                </b>
              </button>
            ))}
          </div>
          <fieldset className={"ev-rating-question " + question.color}>
            <legend>{question.label}</legend>
            <p>{question.question}</p>
            <div className="ev-rating-scale">
              {Array.from({ length: 11 }, (_, n) => (
                <label key={n}>
                  <input
                    type="radio"
                    name={question.key}
                    value={n}
                    checked={scores[question.key] === n}
                    onChange={() =>
                      setScores((s) => ({ ...s, [question.key]: n }))
                    }
                  />
                  <span>{n}</span>
                </label>
              ))}
            </div>
            <div className="ev-rating-anchors">
              <span>0 · Poor</span>
              <span>10 · Excellent</span>
            </div>
          </fieldset>
          <div className="ev-rating-step">
            <button
              type="button"
              disabled={active === 0}
              onClick={() => setActive((a) => a - 1)}
              aria-label="Previous rating area"
            >
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                setScores((s) => ({ ...s, [question.key]: null }));
                setActive((a) => Math.min(ratingQuestions.length - 1, a + 1));
              }}
            >
              Not experienced
            </button>
            <button
              type="button"
              disabled={active === ratingQuestions.length - 1}
              onClick={() => setActive((a) => a + 1)}
            >
              Next
              <ArrowRight size={16} />
            </button>
          </div>
          <label className="ev-rating-consent">
            <input
              type="checkbox"
              required
              checked={attended}
              onChange={(e) => setAttended(e.target.checked)}
            />
            I have attended this event.
          </label>
          <div className="ev-rating-save">
            <button
              className="ev-primary"
              disabled={busy || count < 3 || !attended}
            >
              {busy ? "Saving…" : mine ? "Update ratings" : "Save ratings"}
            </button>
            {mine && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(true)}
              >
                Remove my rating
              </button>
            )}
          </div>
          <p className="ev-rating-hint">
            One saved rating per account. Your name and contact details are
            private.
          </p>
        </form>
      )}
      {message && (
        <p className="ev-rating-message" role={error ? "alert" : "status"}>
          {message}
        </p>
      )}
    </section>
  );
}
