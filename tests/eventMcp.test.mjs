import test from "node:test";
import assert from "node:assert/strict";
import { handleAtlasMcp } from "../src/lib/event-mcp.ts";
const event = {
  id: "public-one",
  slug: "public-event",
  name: "AI Event",
  description: "Public event",
  topics: ["AI"],
  fullName: "",
  city: "San Francisco",
  country: "United States",
  countryCode: "US",
  precision: "city",
  format: "In person",
  start: "2099-01-02",
  end: "2099-01-03",
  dateStatus: "confirmed",
  updatedAt: "2026-12-12",
  website: "https://example.com",
  aliases: [],
  metrics: [],
  followers: 987654,
  notes: "PRIVATE INTERNAL NOTE",
  editorial: { commission: "PRIVATE COMMISSION" },
};
const snapshot = {
  events: [
    event,
    {
      ...event,
      id: "second",
      slug: "second-event",
      name: "Second event",
      start: "",
      end: "",
      dateStatus: "tba",
    },
  ],
  metadata: { updatedAt: "2026-12-12" },
};
const headers = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  "MCP-Protocol-Version": "2025-06-18",
};
const request = (method, params = {}, extra = {}) =>
  new Request("https://3ctrix.com/mcp", {
    method: "POST",
    headers: { ...headers, ...extra },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
async function rpc(method, params = {}, read = async () => snapshot) {
  const response = await handleAtlasMcp(request(method, params), read);
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(response.headers.get("set-cookie"), null);
  return response.json();
}
test("MCP initializes and lists only public read-only tools without reading the catalogue", async () => {
  const never = async () => {
    throw Error("Should not read");
  };
  const init = await rpc(
    "initialize",
    {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "Atlas test", version: "1.0" },
    },
    never,
  );
  assert.equal(init.result.serverInfo.name, "3ctrix-atlas");
  assert.ok(init.result.capabilities.tools);
  const list = await rpc("tools/list", {}, never);
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ["search_events", "get_event", "compare_events"],
  );
  assert.ok(
    list.result.tools.every(
      (t) => t.annotations.readOnlyHint && !t.annotations.destructiveHint,
    ),
  );
});
test("MCP tools search, read and compare public facts without private catalogue or follower fields", async () => {
  const search = await rpc("tools/call", {
    name: "search_events",
    arguments: { query: "AI", country: "US", category: "AI", limit: 1 },
  });
  assert.equal(search.result.structuredContent.total, 2);
  assert.equal(search.result.structuredContent.nextPage, 2);
  const detail = await rpc("tools/call", {
    name: "get_event",
    arguments: { event: "public-event" },
  });
  assert.equal(detail.result.structuredContent.id, "public-one");
  assert.equal(detail.result.structuredContent.venue, null);
  const compare = await rpc("tools/call", {
    name: "compare_events",
    arguments: { events: ["public-one", "second", "missing"] },
  });
  assert.equal(compare.result.structuredContent.events.length, 2);
  assert.equal(compare.result.structuredContent.events[1].startDate, null);
  assert.deepEqual(compare.result.structuredContent.notFound, ["missing"]);
  const all = JSON.stringify([search, detail, compare]);
  for (const secret of [
    "987654",
    "PRIVATE INTERNAL NOTE",
    "PRIVATE COMMISSION",
    "followers",
  ])
    assert.ok(!all.includes(secret));
});
test("invalid filters, oversized inputs and private mutations are rejected", async () => {
  for (const args of [
    { limit: 21 },
    { country: "United States" },
    { email: "private@example.com" },
  ]) {
    const r = await rpc("tools/call", {
      name: "search_events",
      arguments: args,
    });
    assert.ok(r.error || r.result?.isError);
  }
  const badDates = await rpc("tools/call", {
    name: "search_events",
    arguments: { from: "2099-02-31" },
  });
  assert.equal(badDates.result.isError, true);
  for (const name of [
    "save_event",
    "edit_event",
    "rate_event",
    "get_my_plan",
  ]) {
    const r = await rpc("tools/call", { name, arguments: {} });
    assert.ok(r.error || r.result?.isError);
  }
  const missing = await rpc("tools/call", {
    name: "get_event",
    arguments: { event: "missing" },
  });
  assert.equal(missing.result.isError, true);
});
test("HTTP origins and body limits are checked and backend failures reveal no credentials", async () => {
  const noRead = async () => {
    throw Error("PRIVATE credential");
  };
  assert.equal(
    (
      await handleAtlasMcp(
        request("tools/list", {}, { Origin: "https://evil.example" }),
        noRead,
      )
    ).status,
    403,
  );
  const oversized = new Request("https://3ctrix.com/mcp", {
    method: "POST",
    headers,
    body: "x".repeat(17000),
  });
  assert.equal((await handleAtlasMcp(oversized, noRead)).status, 413);
  const broken = await rpc(
    "tools/call",
    { name: "get_event", arguments: { event: "public-one" } },
    noRead,
  );
  assert.equal(broken.result.isError, true);
  assert.ok(!JSON.stringify(broken).includes("PRIVATE credential"));
  const get = await handleAtlasMcp(
    new Request("https://3ctrix.com/mcp", {
      headers: { Accept: "text/event-stream" },
    }),
    noRead,
  );
  assert.equal(get.status, 405);
  const malformed = await handleAtlasMcp(
    new Request("https://3ctrix.com/mcp", {
      method: "POST",
      headers,
      body: "{",
    }),
    noRead,
  );
  assert.equal(malformed.status, 400);
  const notification = new Request("https://3ctrix.com/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    }),
  });
  assert.equal((await handleAtlasMcp(notification, noRead)).status, 202);
});
