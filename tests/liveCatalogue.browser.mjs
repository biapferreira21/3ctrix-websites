import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  eventRow,
  publicEvent,
} from "../supabase/functions/trix-subscriptions/catalogue-model.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8789";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const width of process.env.SKIP_PUBLIC ? [] : [360, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    await context.route("**/api/events/metrics", (r) =>
      r.fulfill({ status: 204 }),
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/events");
    await page.locator(".ev-row").first().waitFor();
    const snapshot = await (
      await page.request.get(base + "/api/events/catalogue")
    ).json();
    assert.equal(snapshot.events.length, 2843);
    assert.equal(snapshot.metadata.total, 2843);
    assert.ok(
      snapshot.events.every(
        (e) =>
          e.followers === undefined &&
          e.metrics.every((m) => m.type !== "linkedin"),
      ),
    );
    assert.equal(
      await page
        .locator(".ev-category-note,.ev-source-coverage,.ev-ranking-note")
        .count(),
      0,
    );
    await page
      .getByRole("searchbox", { name: /Search events/ })
      .fill("Web Summit");
    await page.waitForTimeout(350);
    assert.ok((await page.locator(".ev-row").count()) > 0);
    assert.ok(
      (await page.locator(".ev-row").first().innerText()).includes(
        "Web Summit",
      ),
    );
    await page.getByRole("searchbox", { name: /Search events/ }).fill("");
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Country", exact: true })
      .selectOption("PT");
    await page
      .getByRole("combobox", { name: "Category", exact: true })
      .selectOption("AI");
    await page.waitForTimeout(300);
    assert.ok((await page.locator(".ev-row").count()) > 0);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Public directory fits viewport",
    );
    await page.goto(base + "/events?view=calendar");
    await page.locator(width === 360 ? ".ev-weekly" : ".ev-calendar").waitFor();
    if (width === 360)
      assert.ok(
        await page
          .getByRole("region", { name: "Weekly event agenda" })
          .isVisible(),
      );
    await page.goto(base + "/events?view=categories");
    await page
      .locator(".ev-category-cards,.ev-category-grid")
      .first()
      .waitFor()
      .catch(async () => {
        assert.ok((await page.locator("main").innerText()).includes("AI"));
      });
    const event = snapshot.events.find((e) => e.slug === "web-summit-2027");
    const response = await page.request.get(base + "/events/" + event.slug),
      html = await response.text();
    assert.equal(response.status(), 200);
    assert.ok(html.includes("application/ld+json"));
    assert.ok(html.includes("/api/events/og/" + event.slug));
    const image = await page.request.get(base + "/api/events/og/" + event.slug);
    assert.equal(image.status(), 200);
    assert.equal(image.headers()["content-type"], "image/png");
    const sitemap = await (
      await page.request.get(base + "/sitemap.xml")
    ).text();
    assert.ok(sitemap.includes("/events/" + event.slug));
    assert.ok(sitemap.includes("/events/lisbon"));
    const unauthorised = await page.request.post(base + "/api/events/manage", {
      headers: { Origin: new URL(base).origin },
      data: { action: "access" },
    });
    assert.ok([401, 403].includes(unauthorised.status()));
    await page.goto(base + "/events/" + event.slug);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await context.close();
    console.log(JSON.stringify({ publicWidth: width, passed: true }));
  }
  for (const width of [360, 1280]) {
    const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      }),
      rows = new Map(),
      saves = [];
    await context.route("**/api/events/metrics", (r) =>
      r.fulfill({ status: 204 }),
    );
    await context.route("**/api/events/account", (r) =>
      r.fulfill({
        json: {
          user: {
            id: "fixture-owner",
            email: "owner@example.invalid",
            firstName: "Studio",
            lastName: "Owner",
            profileComplete: true,
          },
        },
      }),
    );
    await context.route("**/api/events/manage", async (route) => {
      const b = route.request().postDataJSON();
      if (b.action === "access")
        return route.fulfill({ json: { allowed: true } });
      if (b.action === "list")
        return route.fulfill({
          json: {
            events: [...rows.values()]
              .filter((r) => !b.status || b.status === r.status)
              .map((r) => ({
                ...publicEvent(r),
                status: r.status,
                revision: r.revision,
              })),
            hasMore: false,
          },
        });
      const save = (input) => {
        const previous = input.id ? rows.get(input.id) : undefined;
        const row = eventRow(input, previous);
        if (
          !previous &&
          [...rows.values()].some(
            (r) =>
              r.name === row.name &&
              r.city === row.city &&
              r.start_date === row.start_date,
          )
        )
          return { status: "duplicate" };
        row.revision = (previous?.revision || 0) + 1;
        row.updated_at = "2026-12-10T12:00:00Z";
        rows.set(row.id, row);
        saves.push(row);
        return {
          ...publicEvent(row),
          status: row.status,
          revision: row.revision,
        };
      };
      if (b.action === "save")
        return route.fulfill({ json: { event: save(b.event) } });
      if (b.action === "import")
        return route.fulfill({
          json: {
            results: b.events.map((e) => {
              const r = save({ ...e, status: "draft" });
              return {
                name: e.name,
                status: r.status === "duplicate" ? "duplicate" : "imported",
              };
            }),
          },
        });
      throw Error("Unexpected admin action");
    });
    const page = await context.newPage();
    await page.goto(base + "/events/manage");
    await page.getByRole("button", { name: "New event", exact: true }).click();
    await page
      .getByLabel("Event name", { exact: true })
      .fill("Studio browser fixture");
    await page
      .getByLabel(/^Description/)
      .fill("A review-only UI fixture. Never sent to production.");
    await page.getByLabel("Start date", { exact: true }).fill("2027-03-10");
    await page.getByLabel("End date", { exact: true }).fill("2027-03-11");
    await page.getByLabel("Country", { exact: true }).selectOption("PT");
    await page.getByLabel("City", { exact: true }).fill("Lisboa");
    await page
      .getByLabel("Official website", { exact: true })
      .fill("https://example.invalid");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Draft saved" }).waitFor();
    assert.equal(saves.at(-1).status, "draft");
    assert.equal(saves.at(-1).city, "Lisbon");
    assert.ok(saves.at(-1).data.coordinates);
    const id = saves.at(-1).id,
      slug = saves.at(-1).slug;
    await page
      .getByRole("button", { name: "Publish event", exact: true })
      .click();
    await page.getByRole("status").filter({ hasText: "Published." }).waitFor();
    assert.equal(saves.at(-1).status, "published");
    assert.equal(saves.at(-1).id, id);
    assert.equal(saves.at(-1).slug, slug);
    await page
      .getByLabel(/^Description/)
      .fill("Edited without changing the permanent link.");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await page.getByRole("status").filter({ hasText: "Published." }).waitFor();
    assert.equal(
      saves.at(-1).description,
      "Edited without changing the permanent link.",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Admin form fits viewport",
    );
    await page.screenshot({
      path: `/tmp/3ctrix-live-manager-${width}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Archive", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Archived." }).waitFor();
    assert.equal(saves.at(-1).status, "archived");
    await page.getByRole("button", { name: "All events", exact: true }).click();
    await page.getByText("Import Excel or CSV", { exact: true }).click();
    await page.locator("input[type=file]").setInputFiles({
      name: "events.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Name,Categories,City,Country,Start date\nCSV review fixture,AI,Lisbon,Portugal,2027-05-12\n",
      ),
    });
    await page
      .getByRole("button", { name: "Import 1 draft", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Import 1 draft", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "1 draft added" })
      .waitFor();
    await page
      .locator("input[type=file]")
      .setInputFiles("/tmp/3ctrix-live-import.xlsx");
    await page
      .getByRole("button", { name: "Import 1 draft", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Import 1 draft", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "1 draft added" })
      .waitFor();
    assert.ok(
      [...rows.values()].some(
        (r) => r.name === "Spreadsheet review fixture" && r.status === "draft",
      ),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await context.close();
    console.log(
      JSON.stringify({
        adminWidth: width,
        passed: true,
        writes: "mocked-only",
      }),
    );
  }
  if (new URL(base).hostname === "127.0.0.1") {
    const request = await browser.newContext();
    const original = await (
      await request.request.get(base + "/api/events/catalogue")
    ).json();
    const e = {
      ...original.events[0],
      id: "local-only-live-check",
      slug: "brand-new-dynamic-page-check",
      name: "Local live catalogue check",
      start: "2027-08-01",
      end: "2027-08-02",
    };
    fs.writeFileSync("/tmp/3ctrix-live-extra-event.json", JSON.stringify(e));
    try {
      await new Promise((r) => setTimeout(r, 16000));
      const response = await request.request.get(base + "/events/" + e.slug);
      const html = await response.text();
      assert.equal(response.status(), 200);
      assert.ok(html.includes(e.name));
      assert.ok(html.includes("/api/events/og/" + e.slug));
      const snapshot = await (
        await request.request.get(base + "/api/events/catalogue")
      ).json();
      assert.equal(snapshot.metadata.total, 2844);
      assert.ok(snapshot.events.some((x) => x.id === e.id));
      const legacy = await (
        await request.request.get(base + "/events/catalogue.json")
      ).json();
      assert.equal(legacy.length, 2844);
      assert.ok(
        (
          await (await request.request.get(base + "/sitemap.xml")).text()
        ).includes("/events/" + e.slug),
      );
      assert.equal(
        (await request.request.get(base + "/api/events/og/" + e.slug)).status(),
        200,
      );
      console.log(
        JSON.stringify({
          newEventWithoutRebuild: true,
          oldLinks: true,
          sitemap: true,
          shareImage: true,
          writes: "local-bridge-only",
        }),
      );
    } finally {
      fs.unlinkSync("/tmp/3ctrix-live-extra-event.json");
      await request.close();
    }
  }
} finally {
  await browser.close();
}
