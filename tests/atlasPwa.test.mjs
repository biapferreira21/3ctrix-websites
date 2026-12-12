import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
const source = readFileSync("public/atlas-sw.js", "utf8");
function worker(transport) {
  const handlers = {};
  vm.runInNewContext(source, {
    URL,
    Response,
    fetch: transport,
    self: {
      location: { origin: "https://3ctrix.com" },
      addEventListener: (name, fn) => {
        handlers[name] = fn;
      },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    get caches() {
      throw Error("No response should be cached");
    },
  });
  return handlers;
}
function navigate(handlers, path, extra = {}) {
  let response;
  handlers.fetch({
    request: {
      url: "https://3ctrix.com" + path,
      method: "GET",
      mode: "navigate",
      ...extra,
    },
    respondWith: (p) => {
      response = p;
    },
  });
  return response;
}
test("worker always obtains fresh public and private pages, never saving a personal response", async () => {
  let online = true,
    calls = 0;
  const h = worker(async () => {
    calls++;
    if (!online) throw Error("Offline");
    return new Response("PRIVATE PLAN CONTENT");
  });
  assert.equal(
    await (await navigate(h, "/events/plans")).text(),
    "PRIVATE PLAN CONTENT",
  );
  online = false;
  for (const path of [
    "/events",
    "/events/ai-usa",
    "/events/plans",
    "/events/account",
  ]) {
    const response = await navigate(h, path),
      body = await response.text();
    assert.equal(response.status, 503);
    assert.match(body, /You're offline/);
    assert.ok(!body.includes("PRIVATE PLAN CONTENT"));
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal(calls, 5);
});
test("API calls, account writes, background fetches and other sites stay outside the navigation fallback", () => {
  const h = worker(() => {
    throw Error("Should not intercept");
  });
  assert.equal(navigate(h, "/api/events/plans"), undefined);
  assert.equal(navigate(h, "/events/account", { method: "POST" }), undefined);
  assert.equal(
    navigate(h, "/events/catalogue.json", { mode: "cors" }),
    undefined,
  );
  assert.equal(navigate(h, "/about"), undefined);
  assert.equal(
    navigate(h, "/events", { url: "https://external.example/events" }),
    undefined,
  );
});
