"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import Link from "next/link";
import { type DirectoryEvent } from "@/lib/events";
export function EventCorrection({
  open,
  onClose,
  event,
  events,
  mode = "correction",
}: {
  open: boolean;
  onClose: () => void;
  event?: DirectoryEvent;
  events: DirectoryEvent[];
  mode?: "correction" | "submit";
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false);
  useEffect(() => {
    const d = dialog.current;
    if (open && !d?.open) {
      setMessage("");
      d?.showModal();
    } else if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="ev-dialog ev-correction"
      aria-labelledby="ev-correction-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="ev-dialog-top">
        <span className="ev-eyebrow">HELP KEEP IT USEFUL</span>
        <button
          type="button"
          aria-label="Close correction form"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </div>
      <h2 id="ev-correction-title">
        {mode === "submit" ? "Submit an event" : "Suggest a correction"}
      </h2>
      {open && (
        <form
          key={event?.id || "any"}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              name = String(f.get("event") || ""),
              selected = event || events.find((x) => x.name === name);
            setBusy(true);
            setMessage("");
            try {
              const r = await fetch("/api/contact", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    formType: "studio",
                    nome: String(f.get("name") || "Event directory visitor"),
                    email: f.get("email"),
                    servico:
                      mode === "submit"
                        ? "Submit an event"
                        : "Event directory correction",
                    mensagem: `Event: ${selected?.name || name}\nEvent ID: ${selected?.id || "Not matched"}\nOfficial source: ${String(f.get("source") || "Not supplied")}\n\n${String(f.get("message") || "")}`,
                    consentimento: f.get("consent") === "on",
                    _gotcha: f.get("_gotcha"),
                  }),
                }),
                data = await r.json();
              if (!r.ok)
                throw Error(data.error || "The correction could not be sent.");
              setError(false);
              setMessage(
                "Thank you. Your information has been sent to 3C Trix for review.",
              );
            } catch (e) {
              setError(true);
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Event
            <input
              name="event"
              defaultValue={event?.name || ""}
              readOnly={!!event}
              list="correction-events"
              required
              maxLength={300}
            />
          </label>
          {event && (
            <label>
              Event ID
              <input name="eventId" value={event.id} readOnly />
            </label>
          )}
          {!event && mode !== "submit" && (
            <datalist id="correction-events">
              {events.map((e) => (
                <option key={e.id} value={e.name} />
              ))}
            </datalist>
          )}
          <label>
            Your name (optional)
            <input name="name" autoComplete="name" maxLength={100} />
          </label>
          <label>
            Your email
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label>
            {mode === "submit"
              ? "Event details and dates"
              : "What needs correcting?"}
            <textarea
              name="message"
              required
              minLength={10}
              maxLength={3500}
              rows={4}
            />
          </label>
          <label>
            {mode === "submit"
              ? "Official event website"
              : "Official source link (optional)"}
            <input
              name="source"
              type="url"
              required={mode === "submit"}
              maxLength={500}
            />
          </label>
          <label className="ev-form-consent">
            <input name="consent" type="checkbox" required />I agree to be
            contacted about this submission.{" "}
            <Link href="/politica-de-privacidade">Privacy policy</Link>
          </label>
          <label className="ev-honeypot" aria-hidden="true">
            Leave empty
            <input name="_gotcha" tabIndex={-1} autoComplete="off" />
          </label>
          <button className="ev-primary" disabled={busy}>
            {busy
              ? "Sending…"
              : mode === "submit"
                ? "Submit event"
                : "Send correction"}
          </button>
          {message && <p role={error ? "alert" : "status"}>{message}</p>}
        </form>
      )}
    </dialog>
  );
}
