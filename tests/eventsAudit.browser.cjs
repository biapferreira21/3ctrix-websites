const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:3000",
  out = "/tmp/3ctrix-events-qa";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 360, height: 800 },
      acceptDownloads: true,
    });
    context.setDefaultTimeout(20000);
    const page = await context.newPage(),
      errors = [],
      metrics = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/api/events/metrics", (r) => {
      metrics.push(r.request().postDataJSON());
      return r.fulfill({ status: 204 });
    });
    const data = await (
        await page.request.get(base + "/events/catalogue.json")
      ).json(),
      ethcc = data.find((e) => e.id === "xl-895"),
      web = data.find((e) => e.id === "xl-2107");
    // The individual page must contain its content and SEO metadata before JavaScript.
    const response = await page.request.get(base + "/events/" + web.slug),
      html = await response.text();
    assert.equal(response.status(), 200);
    assert.ok(html.includes("Web Summit"));
    assert.ok(html.includes('property="og:image"'));
    assert.ok(html.includes("/events/og/" + web.slug + ".webp"));
    assert.equal(
      html.match(/<meta property="og:image" content="([^"]+)"/)[1],
      "https://3ctrix.com/events/og/" + web.slug + ".webp",
    );
    assert.ok(html.includes("https://3ctrix.com/events/" + web.slug));
    const schemaText = html.match(
        /<script type="application\/ld\+json">(.*?)<\/script>/s,
      )[1],
      schema = JSON.parse(schemaText);
    assert.equal(schema["@type"], "Event");
    assert.equal(schema.startDate, web.start);
    assert.ok(schema.eventAttendanceMode);
    assert.equal(schema.url, "https://3ctrix.com/events/" + web.slug);
    assert.ok(schema.location);
    const sitemap = await (
      await page.request.get(base + "/sitemap.xml")
    ).text();
    for (const e of data)
      assert.ok(sitemap.includes("/events/" + e.slug + "<"), "sitemap " + e.id);
    for (const slug of ["ai", "lisbon", "2027-03"]) {
      const r = await page.request.get(base + "/events/" + slug);
      assert.equal(r.status(), 200);
      assert.ok((await r.text()).includes("<h1>"));
    }
    await page.goto(base + "/events/ai");
    await page.locator(".ev-landing-list>a").first().waitFor();
    assert.equal(await page.locator(".ev-landing-list>a").count(), 30);
    await page
      .getByRole("button", { name: "Show more events", exact: true })
      .click();
    assert.equal(await page.locator(".ev-landing-list>a").count(), 60);
    assert.ok(sitemap.includes("<lastmod>2026-10-23"));
    assert.ok(
      (await page.request.get(base + "/og.png"))
        .headers()
        ["content-type"].includes("image"),
    );
    assert.ok(
      (await (await page.request.get(base + "/og.png")).body()).length < 300000,
    );
    const og = await page.request.get(
      base + "/events/og/" + web.slug + ".webp",
    );
    assert.equal(og.status(), 200);
    console.log(
      "static event/collection pages, metadata, schema, sitemap and compressed OG images passed",
    );
    await page.goto(base + "/events?event=xl-1652");
    await page.waitForURL(/\/events\/signal/);
    assert.match(
      await page.getByRole("heading", { level: 1 }).innerText(),
      /Signal Week/,
    );
    await page.goto(base + "/events/" + ethcc.slug);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.match(await page.locator(".ev-practical").innerText(), /590/);
    const downloading = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download .ics", exact: true })
      .click();
    const download = await downloading;
    assert.ok(
      fs
        .readFileSync(await download.path(), "utf8")
        .includes("BEGIN:VCALENDAR"),
    );
    let correction;
    await page.route("**/api/contact", (r) => {
      correction = r.request().postDataJSON();
      return r.fulfill({ json: { ok: true } });
    });
    await page
      .getByRole("button", { name: "Suggest a correction for this event" })
      .click();
    const form = page.locator(".ev-correction[open]");
    assert.equal(
      await form.getByLabel("Event", { exact: true }).inputValue(),
      "EthCC",
    );
    assert.equal(
      await form.getByLabel("Event ID", { exact: true }).inputValue(),
      ethcc.id,
    );
    await form
      .getByLabel("Your email", { exact: true })
      .fill("test@example.com");
    await form
      .getByLabel("What needs correcting?")
      .fill("Please check the official venue address.");
    await form.getByRole("checkbox").check();
    await form
      .getByRole("button", { name: "Send correction", exact: true })
      .click();
    await form.getByRole("status").waitFor();
    assert.ok(correction.mensagem.includes(ethcc.id));
    await page.keyboard.press("Escape");
    let newsletter;
    await page.route("**/api/events/newsletter", (r) => {
      newsletter = r.request().postDataJSON();
      return r.fulfill({
        json: {
          ok: true,
          message: "Check your email to confirm your newsletter subscription.",
        },
      });
    });
    await page.getByLabel("Email for event updates").fill("test@example.com");
    await page.locator(".ev-newsletter").getByRole("checkbox").check();
    await page.getByRole("button", { name: "Subscribe", exact: true }).click();
    await page.locator(".ev-newsletter [role=status]").waitFor();
    assert.equal(newsletter.consent, true);
    await page
      .getByRole("button", { name: "Submit an event", exact: true })
      .click();
    const submit = page.locator(".ev-correction[open]");
    await submit
      .getByLabel("Event", { exact: true })
      .fill("A new public conference");
    await submit
      .getByLabel("Your email", { exact: true })
      .fill("test@example.com");
    await submit
      .getByLabel("Event details and dates")
      .fill("Technology conference with dates to be confirmed.");
    await submit
      .getByLabel("Official event website")
      .fill("https://example.com");
    await submit.getByRole("checkbox").check();
    await submit
      .getByRole("button", { name: "Submit event", exact: true })
      .click();
    await submit.getByRole("status").waitFor();
    assert.equal(correction.servico, "Submit an event");
    await page.keyboard.press("Escape");
    assert.ok(
      await page
        .getByRole("link", { name: "Explore studio services" })
        .isVisible(),
    );
    await page.screenshot({ path: path.join(out, "mobile-event-page.png") });
    await page.evaluate(() =>
      document
        .querySelector(".ev-detail-actions a")
        .addEventListener("click", (e) => e.preventDefault()),
    );
    await page.locator(".ev-detail-actions a").first().click();
    await page.waitForTimeout(100);
    assert.ok(
      metrics.some((e) => e.action === "website" && e.eventId === ethcc.id),
    );
    assert.ok(
      metrics.some((e) => e.action === "calendar" && e.eventId === ethcc.id),
    );
    const undated = data.find((e) => !e.start);
    await page.goto(base + "/events/" + undated.slug);
    let alert;
    await page.route("**/api/events/alerts", (r) => {
      alert = r.request().postDataJSON();
      return r.fulfill({
        json: { ok: true, message: "Check your email to confirm the alert." },
      });
    });
    await page
      .getByRole("button", {
        name: "Notify me when dates are confirmed",
        exact: true,
      })
      .click();
    const alertForm = page.locator(".ev-date-alert");
    await alertForm
      .getByLabel("Email address", { exact: true })
      .fill("test@example.com");
    await alertForm.getByRole("checkbox").check();
    await alertForm
      .getByRole("button", { name: "Request date alert", exact: true })
      .click();
    await alertForm.getByRole("status").waitFor();
    assert.equal(alert.eventId, undated.id);
    await page.goto(base + "/events");
    await page.locator(".ev-row").first().waitFor();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByLabel("Country", { exact: true }).selectOption("AE");
      const box = await page
        .getByLabel("Country", { exact: true })
        .boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    await page.screenshot({ path: path.join(out, "mobile-filters-audit.png") });
    const sizes = await page
      .locator(
        ".ev-source-coverage,.ev-date-state,.ev-unmeasured,.ev-table-audience small,.ev-footer",
      )
      .evaluateAll((xs) =>
        xs
          .filter((e) => e.getBoundingClientRect().height > 0)
          .map((e) => Number.parseFloat(getComputedStyle(e).fontSize)),
      );
    assert.ok(sizes.every((n) => n >= 12));
    await page
      .getByRole("searchbox", { name: "Search events" })
      .fill("NoEventWillEverMatchThisSearch");
    await page.getByText("No events found, yet.").waitFor();
    await page.waitForTimeout(1000);
    assert.ok(metrics.some((e) => e.action === "search_empty"));
    assert.deepEqual(errors, []);
    console.log(
      "PASS: static SEO, legacy aliases, anonymous ICS, prefilled ID corrections, submissions, opt-in newsletter/date alerts, anonymous measurements, mobile sizing and minimum text size. No real emails sent.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
