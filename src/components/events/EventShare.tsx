"use client";
import { useState } from "react";
import { trackSiteAction } from "@/lib/site-analytics.client";
import { Share2, Copy, MessageCircle, Mail, X } from "lucide-react";
export function EventShare({
  url,
  title = "3C Trix Events",
  text = "Find your next event. Make a plan together.",
  label = "Share",
  className = "",
}: {
  url: string;
  title?: string;
  text?: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState("");
  async function share() {
    setMessage("");
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        trackSiteAction("share", { value: "native" });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    setOpen(!open);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      trackSiteAction("share", { value: "copy" });
      setMessage("Link copied");
    } catch {
      setMessage("Copy this link: " + url);
    }
  }
  return (
    <div className={"ev-share " + className}>
      <button type="button" onClick={() => void share()} aria-expanded={open}>
        <Share2 size={15} />
        {label}
      </button>
      {open && (
        <div className="ev-share-menu">
          <button
            type="button"
            className="ev-share-close"
            aria-label="Close sharing"
            onClick={() => setOpen(false)}
          >
            <X size={15} />
          </button>
          <button type="button" onClick={() => void copy()}>
            <Copy size={15} />
            Copy link
          </button>
          <a
            href={"https://wa.me/?text=" + encodeURIComponent(text + " " + url)}
            onClick={() => trackSiteAction("share", { value: "WhatsApp" })}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={15} />
            WhatsApp
          </a>
          <a
            onClick={() => trackSiteAction("share", { value: "email" })}
            href={
              "mailto:?" +
              new URLSearchParams({ subject: title, body: text + "\n\n" + url })
            }
          >
            <Mail size={15} />
            Email
          </a>
        </div>
      )}
      {message && <span role="status">{message}</span>}
    </div>
  );
}
