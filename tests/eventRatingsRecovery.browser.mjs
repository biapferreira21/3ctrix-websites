import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8801";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const recorded = {
  summary: { count: 2, effectiveCount: 1.7, mean: 9.3, dimensions: {} },
  mine: null,
};
const results = [];
try {
  for (const scenario of [
    "temporary-server-error",
    "connection-drop",
    "manual-retry",
    "back-online",
  ]) {
    const context = await browser.newContext({
      viewport: { width: 360, height: 900 },
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
    });
    await context.addInitScript(() =>
      Object.defineProperty(navigator, "doNotTrack", {
        value: "1",
        configurable: true,
      }),
    );
    await context.route("**/api/**", (route) => route.fulfill({ status: 204 }));
    await context.route("**/api/events/account", (route) =>
      route.fulfill({ json: { user: null } }),
    );
    let calls = 0,
      healthy = false;
    await context.route("**/api/events/ratings?*", (route) => {
      calls++;
      if (scenario === "connection-drop" && calls === 1)
        return route.abort("connectionreset");
      if (
        (scenario === "temporary-server-error" && calls === 1) ||
        (["manual-retry", "back-online"].includes(scenario) && !healthy)
      )
        return route.fulfill({
          status: 503,
          json: { error: "Temporarily unavailable" },
        });
      return route.fulfill({ json: recorded });
    });
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/events/rise-of-ai-conference-2027", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const community = page.locator(".ev-community");
    if (["manual-retry", "back-online"].includes(scenario)) {
      await community
        .getByRole("button", { name: "Retry", exact: true })
        .waitFor({ timeout: 10000 });
      assert.equal(calls, 3);
      assert.equal(
        await community
          .getByText("Be the first to rate this event.", { exact: true })
          .count(),
        0,
      );
      healthy = true;
      if (scenario === "manual-retry")
        await community
          .getByRole("button", { name: "Retry", exact: true })
          .click();
      else await page.evaluate(() => dispatchEvent(new Event("online")));
    }
    await community
      .getByText("2 ratings", { exact: false })
      .waitFor({ timeout: 10000 });
    assert.ok((await community.innerText()).includes("9.3"));
    assert.equal(await community.getByRole("alert").count(), 0);
    assert.equal(await community.getByText(/unavailable/i).count(), 0);
    assert.equal(
      calls,
      ["manual-retry", "back-online"].includes(scenario) ? 4 : 2,
    );
    await community
      .getByRole("button", { name: "Sign in to rate", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    assert.deepEqual(errors, []);
    results.push({
      scenario,
      calls,
      recovered: true,
      signInStillRequired: true,
    });
    await context.close();
  }
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
