import { createEventAgentTools } from "@/lib/event-agent-tools";
export function GET() {
  const tools = createEventAgentTools({
    fetch,
    navigate: () => {},
    planChanged: () => {},
  }).map(({ execute, ...definition }) => definition);
  return Response.json(
    {
      schema: "https://3ctrix.com/events/guide#browser-tools",
      name: "3C Trix Events Atlas",
      description:
        "Search technology events and manage the signed-in user’s private event plan.",
      whenToUse: [
        "Find conferences by topic, date and location",
        "Read official event information and public discount codes",
        "Save or remove events in the user’s private plan",
      ],
      documentation: "https://3ctrix.com/events/guide",
      instructions: "https://3ctrix.com/AGENTS.md",
      openapi: "https://3ctrix.com/events/openapi.json",
      remoteMCP: {
        url: "https://3ctrix.com/mcp",
        transport: "streamable-http",
        authentication: "none",
        tools: ["search_events", "get_event", "compare_events"],
        access: "Public event information only. No account data or catalogue mutations.",
      },
      browserTools: {
        protocol: "WebMCP",
        registration: "document.modelContext.registerTool",
        requiresSupportedBrowser: true,
        tools,
      },
      authentication: {
        publicDiscovery: "No authentication required",
        privatePlans:
          "Existing verified user session in this browser, using HttpOnly same-origin cookies",
        signInUrl: "https://3ctrix.com/events/account",
        credentialsAcceptedByTools: false,
        remoteOAuthSupported: false,
      },
      catalogueEditing: "Owner-only; no agent tool changes event records.",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
