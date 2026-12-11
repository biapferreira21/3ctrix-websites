import {
  analyticsPath,
  analyticsDetails,
  type AnalyticsAction,
} from "./site-analytics";
type Item = {
  id: string;
  action: AnalyticsAction;
  path: string;
  eventId?: string;
  [key: string]: unknown;
};
let queue: Item[] = [],
  timer: ReturnType<typeof setTimeout> | undefined;
export function analyticsDisabled() {
  return (
    typeof navigator === "undefined" ||
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true
  );
}
export function flushAnalytics() {
  clearTimeout(timer);
  timer = undefined;
  if (analyticsDisabled()) {
    queue = [];
    return;
  }
  const batch = queue.splice(0, 20);
  if (!batch.length) return;
  let referrer = "";
  try {
    referrer = new URL(document.referrer).origin;
  } catch {}
  const body = JSON.stringify({ events: batch, referrer });
  // No account cookies, email, localStorage or sessionStorage are used.
  void fetch("/api/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    body,
    keepalive: true,
  }).catch(() => {});
}
export function trackSiteAction(
  action: AnalyticsAction,
  details: Record<string, unknown> = {},
) {
  if (analyticsDisabled()) return;
  const path = analyticsPath(location.pathname);
  if (!path) return;
  queue.push({
    ...analyticsDetails(action, details),
    eventId: typeof details.eventId === "string" ? details.eventId : "",
    id: crypto.randomUUID(),
    action,
    path,
  });
  if (queue.length >= 20) flushAnalytics();
  else if (!timer) timer = setTimeout(flushAnalytics, 1000);
}
