import { trackSiteAction } from "./site-analytics.client";
export function trackEventAction(
  action: "website" | "calendar" | "search_empty",
  eventId = "",
  query = "",
) {
  trackSiteAction(action, { eventId, query });
}
