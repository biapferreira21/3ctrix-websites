export function trackEventAction(
  action: "website" | "calendar" | "search_empty",
  eventId = "",
  query = "",
) {
  if (typeof navigator === "undefined" || navigator.doNotTrack === "1") return;
  const body = JSON.stringify({ action, eventId, query: query.slice(0, 120) });
  try {
    if (
      navigator.sendBeacon?.(
        "/api/events/metrics",
        new Blob([body], { type: "application/json" }),
      )
    )
      return;
    void fetch("/api/events/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
