"use client";
import { useState } from "react";
import { type DirectoryEvent } from "@/lib/events";
import { EventLogo } from "./EventPicks";
type Editorial = NonNullable<DirectoryEvent["editorial"]>;
const empty: Editorial = {
  enabled: false,
  ambassador: false,
  note: "",
  code: "",
  benefit: "",
  ticketURL: "",
  postURL: "",
  expiresOn: "",
  order: 0,
};
export function EventEditorialFields({
  event,
  onChange,
  onError,
  onBusy,
}: {
  event: Partial<DirectoryEvent>;
  onChange: (changes: Partial<DirectoryEvent>) => void;
  onError: (message: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const p = { ...empty, ...event.editorial },
    [uploading, setUploading] = useState(false);
  const patch = (key: keyof Editorial, value: string | boolean | number) =>
    onChange({ editorial: { ...p, [key]: value } });
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    onBusy(true);
    onError("");
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 5000000
      )
        throw Error("Choose a PNG, JPEG or WebP logo smaller than 5 MB.");
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 16000000) {
        bitmap.close();
        throw Error("Choose a smaller logo image.");
      }
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 160;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        bitmap.close();
        throw Error("Could not prepare this image.");
      }
      const scale = Math.min(160 / bitmap.width, 160 / bitmap.height);
      ctx.drawImage(
        bitmap,
        (160 - bitmap.width * scale) / 2,
        (160 - bitmap.height * scale) / 2,
        bitmap.width * scale,
        bitmap.height * scale,
      );
      bitmap.close();
      const image = canvas.toDataURL("image/webp", 0.86);
      if (!image.startsWith("data:image/webp;"))
        throw Error("This browser could not prepare a WebP logo.");
      const r = await fetch("/api/events/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "uploadLogo",
          eventId: event.id,
          image,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "The logo could not be uploaded.");
      onChange({ logoURL: d.logoURL });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  return (
    <>
      <details className="evm-wide evm-optional">
        <summary>3C Trix picks & ambassador code</summary>
        <div className="evm-form">
          <label className="evm-toggle evm-wide">
            <input
              type="checkbox"
              checked={p.enabled}
              onChange={(e) => patch("enabled", e.target.checked)}
            />
            Show in 3C Trix picks
          </label>
          <label className="evm-toggle evm-wide">
            <input
              type="checkbox"
              checked={p.ambassador}
              onChange={(e) => patch("ambassador", e.target.checked)}
            />
            Ambassador partnership
          </label>
          <label className="evm-wide">
            Your recommendation
            <textarea
              rows={2}
              maxLength={240}
              value={p.note}
              onChange={(e) => patch("note", e.target.value)}
            />
          </label>
          <label>
            Discount code
            <input
              maxLength={50}
              value={p.code}
              onChange={(e) => patch("code", e.target.value)}
            />
          </label>
          <label>
            Offer
            <input
              placeholder="e.g. 20% off PRO and VIP passes"
              maxLength={120}
              value={p.benefit}
              onChange={(e) => patch("benefit", e.target.value)}
            />
          </label>
          <label>
            Code valid until
            <input
              type="date"
              value={p.expiresOn}
              onChange={(e) => patch("expiresOn", e.target.value)}
            />
          </label>
          <label>
            Display order for the same date
            <input
              type="number"
              min={0}
              max={99}
              value={p.order}
              onChange={(e) => patch("order", Number(e.target.value))}
            />
          </label>
          <label className="evm-wide">
            Offer or booking URL
            <input
              type="url"
              value={p.ticketURL}
              onChange={(e) => patch("ticketURL", e.target.value)}
            />
          </label>
          <small className="evm-wide">
            Saved in Supabase. Recommendations never change the Event index.
          </small>
        </div>
      </details>
      <details className="evm-wide evm-optional">
        <summary>Logo & related post</summary>
        <div className="evm-form">
          <div className="evm-logo-row evm-wide">
            {event.logoURL && (
              <>
                <EventLogo event={event} size={48} />
                <button type="button" onClick={() => onChange({ logoURL: "" })}>
                  Remove logo
                </button>
              </>
            )}
            <label>
              Upload event logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!event.id || uploading}
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <small className="evm-wide">
            {!event.id
              ? "Save a draft before uploading a logo."
              : "Optimised to a small WebP. Shown at 24 px in the index; no placeholder when absent."}
            {uploading ? " Uploading…" : ""}
          </small>
          <label className="evm-wide">
            Related post URL
            <input
              type="url"
              placeholder="https://3ctrix.com/…"
              value={event.postURL || ""}
              onChange={(e) => onChange({ postURL: e.target.value })}
            />
          </label>
        </div>
      </details>
    </>
  );
}
