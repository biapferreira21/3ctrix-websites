"use client";
import { useState } from "react";
import Link from "next/link";
import { EventCorrection } from "./EventCorrection";
export function EventContribute() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Submit an event
      </button>
      <EventCorrection
        open={open}
        onClose={() => setOpen(false)}
        events={[]}
        mode="submit"
      />
    </>
  );
}
export function EventsNewsletter() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false);
  return (
    <section className="ev-newsletter">
      <h2>Good events. In your inbox.</h2>
      <p>
        Occasional event updates from 3C Trix. Confirm by email and unsubscribe
        anytime.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setMessage("");
          try {
            const r = await fetch("/api/events/newsletter", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  email: f.get("email"),
                  consent: f.get("consent") === "on",
                  _gotcha: f.get("_gotcha"),
                }),
              }),
              data = await r.json();
            if (!r.ok) throw Error(data.error || "Please try again.");
            setError(false);
            setMessage(data.message);
          } catch (e) {
            setError(true);
            setMessage((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email for event updates
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            maxLength={254}
          />
        </label>
        <label className="ev-form-consent">
          <input type="checkbox" name="consent" required />
          Send me the 3C Trix events newsletter.{" "}
          <Link href="/politica-de-privacidade">Privacy policy</Link>
        </label>
        <label className="ev-honeypot" aria-hidden="true">
          Leave empty
          <input name="_gotcha" tabIndex={-1} autoComplete="off" />
        </label>
        <button type="submit" className="ev-primary" disabled={busy}>
          {busy ? "Requesting…" : "Subscribe"}
        </button>
        {message && <p role={error ? "alert" : "status"}>{message}</p>}
      </form>
    </section>
  );
}
