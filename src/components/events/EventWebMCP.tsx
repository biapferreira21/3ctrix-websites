"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createEventAgentTools, type AgentTool } from "@/lib/event-agent-tools";
type ModelContext = {
  registerTool: (tool: AgentTool, options?: { signal: AbortSignal }) => unknown;
  unregisterTool?: (name: string) => void;
  waitForToolsUntil?: (promise: Promise<unknown>) => void;
};
export function EventWebMCP() {
  const router = useRouter();
  useEffect(() => {
    const modern = (document as Document & { modelContext?: ModelContext })
      .modelContext;
    const context =
      modern ||
      (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    const tools = createEventAgentTools({
      fetch: window.fetch.bind(window),
      navigate: (path) => router.push(path),
      signIn: () => {
        if (location.pathname.startsWith("/events"))
          window.dispatchEvent(new Event("3ctrix:sign-in"));
        else router.push("/events/account?signin=1");
      },
      planChanged: (plan) =>
        window.dispatchEvent(
          new CustomEvent("3ctrix:plan-changed", { detail: plan }),
        ),
    });
    const registered = Promise.allSettled(
      tools.map(async (tool) => {
        const execute = tool.execute;
        await context.registerTool(
          {
            ...tool,
            execute: async (input, execution) => {
              try {
                const result = await execute(input || {}, execution);
                return modern
                  ? result
                  : {
                      content: [{ type: "text", text: JSON.stringify(result) }],
                    };
              } catch (e) {
                const error = {
                  ok: false,
                  error:
                    e instanceof Error
                      ? e.message
                      : "The action could not be completed.",
                };
                return modern
                  ? error
                  : {
                      content: [{ type: "text", text: JSON.stringify(error) }],
                      isError: true,
                    };
              }
            },
          },
          { signal: controller.signal },
        );
      }),
    );
    context.waitForToolsUntil?.(registered);
    return () => {
      controller.abort();
      if (context.unregisterTool)
        for (const tool of tools) {
          try {
            context.unregisterTool(tool.name);
          } catch {}
        }
    };
  }, [router]);
  return null;
}
