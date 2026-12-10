"use client";
import { useEffect, useState } from "react";
import type { RatingSummary } from "@/lib/event-ratings";
export const ratingChanged = "3ctrix:rating-changed";
export function useEventRatings() {
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/events/ratings", { signal: controller.signal })
      .then(async (r) => {
        if (r.ok) setSummaries((await r.json()).summaries);
      })
      .catch(() => {});
    const update = (event: Event) => {
      const { subject, summary } = (
        event as CustomEvent<{ subject: string; summary: RatingSummary | null }>
      ).detail;
      setSummaries((current) => {
        const next = { ...current };
        if (summary) next[subject] = summary;
        else delete next[subject];
        return next;
      });
    };
    window.addEventListener(ratingChanged, update);
    return () => {
      controller.abort();
      window.removeEventListener(ratingChanged, update);
    };
  }, []);
  return summaries;
}
