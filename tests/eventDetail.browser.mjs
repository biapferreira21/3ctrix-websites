import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8797";
const output = process.env.EVENTS_TEST_OUTPUT || "/tmp/3ctrix-event-design";
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-webgl"],
});
const results = [];
try {
  for (const width of [320, 360, 768, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: width < 700,
      hasTouch: width < 700,
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await context.addInitScript(() =>
      Object.defineProperty(navigator, "share", {
        value: undefined,
        configurable: true,
      }),
    );
    await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
    await context.route("**/api/events/metrics", (r) =>
      r.fulfill({ status: 204 }),
    );
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: null } }),
    );
    await context.route("**/api/events/ratings?*", (r) =>
      r.fulfill({ json: { summary: null, mine: null } }),
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    const response = await page.goto(base + "/events/lisbon-ai-summit-2027", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    assert.equal(response.status(), 200);
    await page
      .getByRole("button", { name: "Save to my plan", exact: true })
      .waitFor();
    await page.waitForFunction(
      () => !document.querySelector(".ev-save-event > button")?.disabled,
    );
    for (const title of ["When", "Where", "Tickets"])
      assert.equal(
        await page.getByRole("heading", { name: title, exact: true }).count(),
        1,
      );
    assert.equal(await page.locator(".ev-fact-card").count(), 3);
    for (const box of await page.locator(".ev-fact-card h2").all())
      assert.ok(
        (await box.boundingBox()).y < 650,
        "Essential headings should be visible at a glance",
      );
    assert.equal(
      await page
        .locator(".ev-event-hero")
        .evaluate((e) => getComputedStyle(e).animationName),
      "none",
    );
    const primary = page.locator(".ev-detail-actions > .ev-primary");
    assert.equal(await primary.innerText(), "Tickets & registration");
    assert.ok(
      (await primary.getAttribute("href")).startsWith(
        "https://tickets.lisbonaisummit.com/",
      ),
    );
    await page.locator(".ev-calendar-options > summary").click();
    const calendar = new URL(
      await page
        .getByRole("link", { name: "Google Calendar" })
        .getAttribute("href"),
    );
    assert.equal(calendar.hostname, "calendar.google.com");
    assert.ok(calendar.searchParams.get("dates").startsWith("20270601"));
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download .ics", exact: true })
      .click();
    const file = await download;
    const content = await fs.readFile(await file.path(), "utf8");
    assert.ok(content.includes("BEGIN:VEVENT") && content.includes("20270601"));
    await page.locator(".ev-calendar-options > summary").click();
    await page
      .getByRole("button", { name: "Save to my plan", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    assert.ok(
      (await page.getByRole("dialog").innerText()).includes("Welcome back."),
    );
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await page.getByRole("button", { name: "Copy link", exact: true }).click();
    await page
      .locator(".ev-detail-actions")
      .getByRole("status")
      .filter({ hasText: "Link copied" })
      .waitFor();
    assert.ok(
      (await page.evaluate(() => navigator.clipboard.readText())).includes(
        "/events/lisbon-ai-summit-2027",
      ),
    );
    await page
      .getByRole("button", { name: "Close sharing", exact: true })
      .click();
    await page.locator(".ev-speaker-list > summary").click();
    assert.equal(await page.locator(".ev-speaker-list li").count(), 16);
    assert.equal(
      await page.locator(".ev-speaker-list").getAttribute("open"),
      "",
    );
    await page.locator(".ev-speaker-list > summary").click();
    await page.locator(".ev-event-score").click();
    assert.equal(
      await page.locator("#event-index-info").getAttribute("open"),
      "",
    );
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent),
      "How the index works",
    );
    await page.locator("#event-index-info > summary").click();
    await page.evaluate(() => scrollTo(0, 0));
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    await page.screenshot({
      path: `${output}/detail-${width}.png`,
      fullPage: true,
    });
    results.push({
      width,
      calendar: true,
      ics: true,
      signIn: true,
      sharing: true,
      speakers: true,
      index: true,
      overflow: false,
    });
    await context.close();
  }
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: true,
    reducedMotion: "no-preference",
  });
  await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
  await context.route("**/api/events/account", (r) =>
    r.fulfill({ json: { user: null } }),
  );
  const page = await context.newPage();
  await page.goto(base + "/events/rise-of-ai-conference-2027", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(
    await page
      .locator(".ev-event-hero")
      .evaluate((e) => getComputedStyle(e).animationName),
    "ev-detail-arrive",
  );
  assert.ok(
    (
      await page
        .locator(".ev-detail-actions > .ev-primary")
        .getAttribute("href")
    ).includes("RISEOFTRIX"),
  );
  assert.ok(
    (await page.locator(".ev-pick-offer").innerText()).includes(
      "10% off the regular Singularity pass",
    ),
  );
  assert.equal(
    await page.getByText(/commission|followers|organisation page/i).count(),
    0,
  );
  await context.close();
  const edgeCases = [
    ["tokenomics-2027", "online"],
    ["semicon-japan-2026", "past"],
    ["ai-context-new-york-2027", "unknown"],
    [
      "open-nexus-india-featuring-agntsummit-kubecon-cloudnativecon-one-summit-open-source-summit-pytorch-conference-2027",
      "long-title",
    ],
  ];
  for (const [slug, kind] of edgeCases) {
    const context = await browser.newContext({
      viewport: { width: 360, height: 900 },
      ignoreHTTPSErrors: true,
      reducedMotion: "reduce",
    });
    await context.route("**/api/analytics", (r) => r.fulfill({ status: 204 }));
    await context.route("**/api/events/metrics", (r) =>
      r.fulfill({ status: 204 }),
    );
    await context.route("**/api/events/account", (r) =>
      r.fulfill({ json: { user: null } }),
    );
    await context.route("**/api/events/ratings?*", (r) =>
      r.fulfill({ json: { summary: null, mine: null } }),
    );
    const page = await context.newPage();
    const response = await page.goto(base + "/events/" + slug, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    assert.equal(response.status(), 200);
    await page.waitForFunction(
      () => !document.querySelector(".ev-save-event > button")?.disabled,
    );
    if (kind === "online") {
      assert.equal(
        await page.locator(".ev-fact-where .ev-fact-value").innerText(),
        "Online",
      );
      assert.equal(
        await page.getByRole("link", { name: "View map" }).count(),
        0,
      );
    }
    if (kind === "past") {
      assert.equal(
        await page.locator(".ev-edition-state").innerText(),
        "Past edition",
      );
      assert.equal(
        await page.locator(".ev-detail-actions > .ev-primary").innerText(),
        "Official website",
      );
    }
    if (kind === "unknown") {
      assert.equal(await page.locator(".ev-calendar-options").count(), 0);
      await page
        .getByRole("button", { name: "Notify me when dates are confirmed" })
        .click();
      await page.locator(".ev-date-alert form").waitFor();
    }
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({
      path: `${output}/detail-${kind}.png`,
      fullPage: true,
    });
    await context.close();
  }
  console.log(
    JSON.stringify({
      passed: results.length,
      results,
      normalMotion: true,
      activeCodePreserved: true,
      edgeCases: edgeCases.map((e) => e[1]),
    }),
  );
  await fs.writeFile(
    output + "/browser-results.json",
    JSON.stringify(results, null, 2),
  );
} finally {
  await browser.close();
}
