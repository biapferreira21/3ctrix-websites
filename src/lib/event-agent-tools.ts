export type AgentInput = Record<string, unknown>;
export type AgentExecution = { signal?: AbortSignal };
export type AgentTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
    untrustedContentHint: boolean;
    consequentialHint: boolean;
  };
  execute: (input: AgentInput, context?: AgentExecution) => Promise<unknown>;
};
type AgentEnvironment = {
  fetch: typeof fetch;
  navigate: (path: string) => void;
  planChanged: (plan: unknown) => void;
  signIn?: () => void;
};
const object = (
  properties: Record<string, unknown> = {},
  required: string[] = [],
) => ({ type: "object", properties, required, additionalProperties: false });
const eventId = {
  type: "string",
  minLength: 1,
  maxLength: 200,
  description: "Event ID or canonical slug from search results.",
};
function id(input: AgentInput) {
  const value = input.eventId;
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9-]{0,199}$/i.test(value))
    throw Error("Use an event ID or slug returned by event search.");
  return value;
}
export function createEventAgentTools(env: AgentEnvironment): AgentTool[] {
  const request = async (
    path: string,
    context?: AgentExecution,
    body?: unknown,
  ) => {
    const r = await env.fetch(path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: context?.signal,
      ...(body === undefined
        ? {}
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
    const data = await r.json();
    if (!r.ok)
      throw Error(data.error || "The request is temporarily unavailable.");
    return data;
  };
  const auth = async (context?: AgentExecution) => {
    const data = await request("/api/events/account", context);
    return {
      authenticated: !!data.user,
      profileComplete: !!data.user?.profileComplete,
    };
  };
  const requireAuth = async (context?: AgentExecution) => {
    const session = await auth(context);
    if (!session.authenticated)
      throw Error(
        "Sign in first using trix_sign_in. A confirmed email account is required.",
      );
    if (!session.profileComplete)
      throw Error(
        "Complete first name and surname on /events/account before saving a plan.",
      );
  };
  const event = async (input: AgentInput, context?: AgentExecution) =>
    request(
      "/events/event.json?event=" + encodeURIComponent(id(input)),
      context,
    );
  const summary = (e: Record<string, unknown>) => ({
    id: e.id,
    name: e.name,
    url: e.url,
    startDate: e.startDate,
    endDate: e.endDate,
    dateStatus: e.dateStatus,
    city: e.city,
    country: e.country,
  });
  const tool = (
    name: string,
    description: string,
    inputSchema: Record<string, unknown>,
    execute: AgentTool["execute"],
    readOnly = true,
  ): AgentTool => ({
    name,
    description,
    inputSchema,
    execute,
    annotations: {
      readOnlyHint: readOnly,
      untrustedContentHint: true,
      consequentialHint: false,
    },
  });
  const edit =
    (action: "add" | "remove"): AgentTool["execute"] =>
    async (input, context) => {
      await requireAuth(context);
      const e = await event(input, context);
      const plan = await request("/api/events/plans", context, {
        action,
        eventId: e.id,
      });
      env.planChanged(plan);
      return {
        saved: action === "add",
        event: summary(e),
        savedEventCount: plan.events.length,
      };
    };
  return [
    tool(
      "trix_search_events",
      "Find technology events by topic, city, country or date. Use before choosing an event; results include canonical URLs and date certainty.",
      object({
        query: { type: "string", maxLength: 200 },
        category: {
          type: "string",
          enum: [
            "AI",
            "Crypto",
            "Tech",
            "Fintech",
            "Software",
            "Robotics",
            "Automation",
          ],
        },
        city: { type: "string", maxLength: 120 },
        country: { type: "string", pattern: "^[A-Za-z]{2}$" },
        from: { type: "string", format: "date" },
        to: { type: "string", format: "date" },
        dates: {
          type: "string",
          enum: ["upcoming", "confirmed", "tba", "all"],
        },
        page: { type: "integer", minimum: 1, maximum: 10000 },
        limit: { type: "integer", minimum: 1, maximum: 5 },
      }),
      async (input, context) => {
        const p = new URLSearchParams();
        const allowed = [
          "query",
          "category",
          "city",
          "country",
          "from",
          "to",
          "dates",
          "page",
          "limit",
        ];
        if (Object.keys(input).some((k) => !allowed.includes(k)))
          throw Error("Unsupported search argument.");
        for (const [k, v] of Object.entries(input)) {
          if (typeof v !== "string" && typeof v !== "number")
            throw Error("Invalid search argument.");
          p.set(k === "query" ? "q" : k, String(v));
        }
        const limit = Number(p.get("limit") || 3);
        if (!Number.isInteger(limit) || limit < 1 || limit > 5)
          throw Error("Use a limit from 1 to 5.");
        p.set("limit", String(limit));
        const data = await request("/events/feed.json?" + p, context);
        return {
          total: data.total,
          page: data.page,
          next: data.next,
          events: data.events.map(summary),
        };
      },
    ),
    tool(
      "trix_get_event",
      "Read an event’s dates, venue, ticket links and any public discount code. Confirm current booking conditions with the organiser.",
      object({ eventId }, ["eventId"]),
      event,
    ),
    tool(
      "trix_open_event",
      "Show an event page in this browser using an ID or slug from search.",
      object({ eventId }, ["eventId"]),
      async (input, context) => {
        const e = await event(input, context);
        const url = new URL(e.url);
        if (
          url.origin !== "https://3ctrix.com" ||
          !/^\/events\/[a-z0-9-]+$/.test(url.pathname)
        )
          throw Error("Invalid event URL.");
        env.navigate(url.pathname);
        return { opened: e.url };
      },
      false,
    ),
    tool(
      "trix_auth_status",
      "Check whether this browser has a verified signed-in account and complete profile. Does not expose credentials or contact details.",
      object(),
      async (_input, context) => auth(context),
    ),
    tool(
      "trix_sign_in",
      "Open the existing sign-in or account form. The user completes authentication in the website; no password or token is passed to this tool.",
      object(),
      async () => {
        if (env.signIn) env.signIn();
        else env.navigate("/events/account?signin=1");
        return {
          authentication:
            "Complete sign-in or registration on this page, then call trix_auth_status. Email confirmation and first name/surname are required.",
        };
      },
      false,
    ),
    tool(
      "trix_get_my_plan",
      "Read events saved in the current signed-in user’s private plan. Sign in first. Does not publish or share the plan.",
      object(),
      async (_input, context) => {
        await requireAuth(context);
        const plan = await request("/api/events/plans", context);
        return {
          total: plan.events.length,
          events: plan.events.map((e: Record<string, unknown>) => ({
            id: e.id,
            name: e.name,
            url: "https://3ctrix.com/events/" + e.slug,
            startDate: e.start,
            endDate: e.end,
          })),
          shared: !!plan.shareURL,
        };
      },
    ),
    tool(
      "trix_save_event",
      "Save an event to the current user’s private plan. Requires a verified signed-in account and complete profile. No booking or public sharing.",
      object({ eventId }, ["eventId"]),
      edit("add"),
      false,
    ),
    tool(
      "trix_remove_saved_event",
      "Remove an event from the current user’s private plan. Requires sign-in. Does not alter the event catalogue.",
      object({ eventId }, ["eventId"]),
      edit("remove"),
      false,
    ),
    tool(
      "trix_open_my_plan",
      "Open the user’s plan. Publishing a shared snapshot remains an explicit action using the page’s Share my plan control.",
      object(),
      async () => {
        env.navigate("/events/plans");
        return { opened: "https://3ctrix.com/events/plans" };
      },
      false,
    ),
  ];
}
