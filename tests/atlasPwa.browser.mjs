import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://localhost:8797";
const output = process.env.EVENTS_TEST_OUTPUT || "/tmp/3ctrix-launch";
await fs.mkdir(output, { recursive: true });
const launch = {
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
};
const contexts = new Set(),
  profiles = [];
let browser;
const report = [];
try {
  for (const width of [360, 1280]) {
    const profile = await fs.mkdtemp(output + "/pwa-profile-");
    profiles.push(profile);
    const context = await chromium.launchPersistentContext(profile, {
      ...launch,
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    contexts.add(context);
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: null } }),
    );
    await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
    const page = await context.newPage();
    await page.goto(base + "/events/ai-usa", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, {
      timeout: 60000,
    });
    const cdp = await context.newCDPSession(page),
      manifest = await cdp.send("Page.getAppManifest");
    assert.equal(manifest.errors.length, 0, JSON.stringify(manifest.errors));
    const data = JSON.parse(manifest.data);
    assert.equal(data.id, "/events");
    assert.equal(data.display, "standalone");
    const installability = await cdp.send("Page.getInstallabilityErrors");
    assert.deepEqual(
      installability.installabilityErrors,
      [],
      JSON.stringify(installability),
    );
    await page.evaluate(() => {
      window.__installCalls = 0;
      const e = new Event("beforeinstallprompt", { cancelable: true });
      Object.defineProperties(e, {
        prompt: {
          value: async () => {
            window.__installCalls++;
          },
        },
        userChoice: { value: Promise.resolve({ outcome: "dismissed" }) },
      });
      dispatchEvent(e);
    });
    const button = page.getByRole("button", {
      name: "Install Atlas",
      exact: true,
    });
    await button.waitFor();
    assert.equal(await page.evaluate(() => window.__installCalls), 0);
    await button.scrollIntoViewIfNeeded();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: output + "/install-" + width + ".png" });
    await button.click();
    assert.equal(await page.evaluate(() => window.__installCalls), 1);
    await context.setOffline(true);
    for (const path of ["/events/ai-usa", "/events/plans"]) {
      const response = await page.goto(base + path, {
        waitUntil: "domcontentloaded",
      });
      assert.equal(response.status(), 503);
      await page.getByRole("heading", { name: "You're offline." }).waitFor();
      assert.ok(
        !(await page.locator("body").innerText()).includes(
          "PRIVATE PLAN CONTENT",
        ),
      );
    }
    assert.deepEqual(await page.evaluate(() => caches.keys()), []);
    assert.equal(
      await page.evaluate(() =>
        fetch("/api/events/plans").then(
          () => false,
          () => true,
        ),
      ),
      true,
    );
    await context.setOffline(false);
    await page.goto(base + "/events/ai-usa", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("heading", {
        name: "AI conferences & events in the USA",
        exact: true,
      })
      .waitFor();
    report.push({
      width,
      manifest: true,
      installability: true,
      installPromptOnlyOnClick: true,
      offlineFallback: true,
      noPrivateCache: true,
      onlineRecovery: true,
    });
    await context.close();
    contexts.delete(context);
  }
  browser = await chromium.launch(launch);
  const ios = await browser.newContext({
    viewport: { width: 360, height: 900 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    reducedMotion: "reduce",
  });
  await ios.route("**/api/events/account", (r) =>
    r.fulfill({ json: { user: null } }),
  );
  await ios.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
  const page = await ios.newPage();
  await page.goto(base + "/events/ai-usa", { waitUntil: "domcontentloaded" });
  await page.locator(".ev-install-help summary").click();
  await page
    .getByText(
      "Open your browser’s Share menu, then choose Add to Home Screen.",
    )
    .waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  report.push({ iosInstructions: true, noOverflow: true });
  await ios.close();
  await fs.writeFile(
    output + "/pwa-browser-report.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
} finally {
  for (const context of contexts) await context.close();
  await browser?.close();
  for (const profile of profiles)
    await fs.rm(profile, { recursive: true, force: true });
}
