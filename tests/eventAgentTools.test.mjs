import test from "node:test";
import assert from "node:assert/strict";
import { createEventAgentTools } from "../src/lib/event-agent-tools.ts";
function fixture(member = null) {
  const calls = [],
    changes = [],
    navigation = [];
  const tools = createEventAgentTools({
    fetch: async (url, options = {}) => {
      calls.push({ url, options });
      if (url === "/api/events/account") return Response.json({ user: member });
      if (url.startsWith("/events/event.json"))
        return Response.json({
          id: "event-one",
          name: "Event One",
          url: "https://3ctrix.com/events/event-one",
          startDate: "2027-03-01",
        });
      if (url.startsWith("/events/feed.json"))
        return Response.json({
          total: 1,
          page: 1,
          next: null,
          events: [
            {
              id: "event-one",
              name: "Event One",
              url: "https://3ctrix.com/events/event-one",
            },
          ],
        });
      if (url === "/api/events/plans")
        return Response.json({
          events: [{ id: "event-one", slug: "event-one", name: "Event One" }],
          shareURL: "https://3ctrix.com/events/plans?share=private-token",
        });
      throw Error("Unexpected request");
    },
    navigate: (path) => navigation.push(path),
    planChanged: (plan) => changes.push(plan),
  });
  return {
    tools,
    calls,
    changes,
    navigation,
    tool: (name) => tools.find((t) => t.name === name),
  };
}
test("unauthenticated agents cannot read or change private plans", async () => {
  const f = fixture();
  await assert.rejects(
    f.tool("trix_save_event").execute({ eventId: "event-one" }),
    /Sign in/,
  );
  await assert.rejects(f.tool("trix_get_my_plan").execute({}), /Sign in/);
  assert.ok(f.calls.every((c) => c.options.method === "GET"));
  assert.equal(f.changes.length, 0);
});
test("authenticated incomplete profiles cannot save events", async () => {
  const f = fixture({ id: "member", profileComplete: false });
  await assert.rejects(
    f.tool("trix_save_event").execute({ eventId: "event-one" }),
    /Complete first name/,
  );
  assert.ok(f.calls.every((c) => c.options.method === "GET"));
});
test("verified browser sessions use only the existing current-user plan action", async () => {
  const f = fixture({
    id: "member",
    profileComplete: true,
    email: "private@example.invalid",
  });
  const controller = new AbortController();
  const result = await f
    .tool("trix_save_event")
    .execute(
      { eventId: "event-one", userId: "different-user" },
      { signal: controller.signal },
    );
  assert.equal(result.saved, true);
  const write = f.calls.find((c) => c.options.method === "POST");
  assert.equal(write.url, "/api/events/plans");
  assert.deepEqual(JSON.parse(write.options.body), {
    action: "add",
    eventId: "event-one",
  });
  assert.equal(write.options.credentials, "same-origin");
  assert.equal(write.options.signal, controller.signal);
  assert.equal(f.changes.length, 1);
  const status = await f.tool("trix_auth_status").execute({});
  assert.deepEqual(status, { authenticated: true, profileComplete: true });
  assert.ok(!JSON.stringify(result).includes("private@example.invalid"));
});
test("plan output excludes share tokens and authentication never accepts credentials", async () => {
  const f = fixture({
    id: "member",
    profileComplete: true,
    email: "secret@example.invalid",
  });
  const result = await f.tool("trix_get_my_plan").execute({});
  assert.equal(result.shared, true);
  assert.ok(!JSON.stringify(result).includes("private-token"));
  await f.tool("trix_sign_in").execute({});
  assert.deepEqual(f.navigation, ["/events/account?signin=1"]);
  assert.equal(f.tool("trix_sign_in").inputSchema.additionalProperties, false);
  assert.deepEqual(f.tool("trix_sign_in").inputSchema.properties, {});
});
test("search is bounded and navigation cannot receive arbitrary URLs", async () => {
  const f = fixture();
  await assert.rejects(
    f.tool("trix_search_events").execute({ limit: 100 }),
    /limit/,
  );
  await assert.rejects(
    f.tool("trix_get_event").execute({ eventId: "https://evil.example" }),
    /ID or slug/,
  );
  await f.tool("trix_search_events").execute({ query: "AI", country: "PT" });
  const search = new URL(f.calls[0].url, "https://3ctrix.com");
  assert.equal(search.searchParams.get("q"), "AI");
  assert.equal(search.searchParams.get("limit"), "3");
  assert.equal(f.tools.length, 9);
  assert.ok(
    !f.tools.some((t) => /edit|rating|purchase|payment|publish/.test(t.name)),
  );
});
