export const analyticsActions = [
  "page_view",
  "search",
  "search_empty",
  "view",
  "filter",
  "sort",
  "website",
  "calendar",
  "save",
  "rating",
  "share",
  "newsletter",
  "signup",
] as const;
export type AnalyticsAction = (typeof analyticsActions)[number];
export function analyticsPath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !/^\/[a-zA-Z0-9/_-]*$/.test(value) ||
    value.length > 200
  )
    return null;
  const path = value.replace(/\/+$/, "") || "/";
  if (
    /^\/(api|_next)(\/|$)/.test(path) ||
    /^\/events\/(account|manage|analytics|plans|plan|shared|confirm|unsubscribe)(\/|$)/.test(
      path,
    )
  )
    return null;
  return path;
}
export function analyticsText(value: unknown, max = 100) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFKC").trim().slice(0, max);
  return /@|https?:|www\.|\d[\d\s()+-]{6,}/i.test(text) ? "[redacted]" : text;
}
export function analyticsDetails(
  action: AnalyticsAction,
  input: Record<string, unknown>,
) {
  const details: Record<string, string | number> = {};
  if (action === "search" || action === "search_empty") {
    details.query = analyticsText(input.query);
    details.results = Math.max(
      0,
      Math.min(100000, Math.floor(Number(input.results) || 0)),
    );
  }
  if (["view", "filter", "sort", "share"].includes(action)) {
    details.value = analyticsText(input.value, 80);
    if (action === "filter") details.key = analyticsText(input.key, 30);
  }
  return details;
}
