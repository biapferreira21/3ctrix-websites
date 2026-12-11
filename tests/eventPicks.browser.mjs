import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import { visiblePick } from "../src/lib/event-offers.ts";
import {
  publicEvent,
  eventRow,
  importRow,
  editorialFields,
} from "../supabase/functions/trix-subscriptions/catalogue-model.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"),
  base = process.env.EVENTS_TEST_URL || "http://127.0.0.1:8789";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const width of [360, 1280]) {
    const c = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      ignoreHTTPSErrors: true,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await c.route("**/api/events/metrics", (r) => r.fulfill({ status: 204 }));
    const p = await c.newPage();
    const snapshot = await (await p.request.get(base + "/api/events/catalogue")).json();
    const expectedPicks = snapshot.events.filter((e) => visiblePick(e, new Date().toISOString().slice(0, 10))).length;
    await p.goto(base + "/events?view=picks");
    await p.locator(".ev-pick-card").first().waitFor();
    assert.equal(await p.locator(".ev-pick-card").count(), expectedPicks);
    assert.equal(await p.locator(".ev-toolbar").count(), 0);
    assert.ok((await p.locator(".ev-hero").boundingBox()).height < 180);
    assert.equal(await p.getByText("AMBBZF20", { exact: true }).count(), 2);
    await p
      .getByRole("button", { name: "Copy code Beatriz200", exact: true })
      .click();
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "Beatriz200",
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({
      path: `/tmp/3ctrix-picks-${width}.png`,
      fullPage: true,
    });
    await p.getByRole("button", { name: "Ranking", exact: true }).click();
    await p.locator(".ev-row").first().waitFor();
    assert.equal(
      await p
        .locator(".ev-row .ev-pick-offer,.ev-row .ev-pick-relationship")
        .count(),
      0,
    );
    assert.equal(await p.locator(".ev-pick-card").count(), 0);
    await c.route("**/api/events/catalogue", async (route) => {
      const r = await route.fetch(),
        d = await r.json();
      d.events.forEach(
        (e) => (e.logoURL = "https://3ctrix.com/3ctrix-logo.svg"),
      );
      await route.fulfill({ json: d });
    });
    await c.route("https://3ctrix.com/3ctrix-logo.svg", (r) =>
      r.fulfill({
        contentType: "image/svg+xml",
        body: fs.readFileSync("public/3ctrix-logo.svg"),
      }),
    );
    await p.goto(base + "/events");
    await p.locator(".ev-row .ev-event-logo").first().waitFor();
    const logo = await p
      .locator(".ev-row .ev-event-logo")
      .first()
      .boundingBox();
    assert.equal(logo.width, 24);
    assert.equal(logo.height, 24);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.goto(base + "/events/stablecon-emea-2027");
    await p.getByText("Beatriz200", { exact: true }).waitFor();
    assert.ok(
      await p.getByText("Ambassador partnership", { exact: true }).isVisible(),
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.goto(base + "/events/web-summit-2027");
    await p.getByRole("heading", { level: 1 }).waitFor();
    assert.equal(await p.locator(".ev-pick-offer").count(), 0);
    await c.close();
    console.log(
      JSON.stringify({
        publicWidth: width,
        picks: expectedPicks,
        rankingUntouched: true,
        logoPixels: 24,
        passed: true,
      }),
    );
  }
  for (const width of [360, 1280]) {
    const c = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      ignoreHTTPSErrors: true,
    });
    let row = importRow(
      JSON.parse(fs.readFileSync("public/events/catalogue.json"))[0],
    );
    row.name = "Owner-only editorial fixture";
    row.revision = 1;
    row.data.editorial = { enabled: false, code: "Draft20" };
    let uploaded = false;
    await c.route("**/api/events/metrics", (r) => r.fulfill({ status: 204 }));
    await c.route("**/api/events/account", (r) =>
      r.fulfill({
        json: {
          user: {
            id: "fixture",
            email: "owner@example.invalid",
            firstName: "Studio",
            lastName: "Owner",
            profileComplete: true,
          },
        },
      }),
    );
    const managed = () => ({
      ...publicEvent(row),
      status: row.status,
      revision: row.revision,
      editorial: editorialFields(row.data.editorial, true),
    });
    await c.route("**/api/events/manage", async (route) => {
      const b = route.request().postDataJSON();
      if (b.action === "access")
        return route.fulfill({ json: { allowed: true } });
      if (b.action === "list")
        return route.fulfill({ json: { events: [managed()], hasMore: false } });
      if (b.action === "uploadLogo") {
        assert.ok(b.image.startsWith("data:image/webp;base64,"));
        assert.ok(Buffer.from(b.image.split(",")[1], "base64").length < 80000);
        uploaded = true;
        return route.fulfill({
          json: {
            logoURL:
              "https://jvvixaznbjjssghghicw.supabase.co/storage/v1/object/public/event-logos/fixture/logo.webp",
          },
        });
      }
      if (b.action === "save") {
        const next = eventRow(b.event, row);
        next.revision = row.revision + 1;
        row = next;
        return route.fulfill({ json: { event: managed() } });
      }
      throw Error("Unexpected management action");
    });
    await c.route(
      "https://jvvixaznbjjssghghicw.supabase.co/storage/v1/object/public/event-logos/fixture/logo.webp",
      (r) =>
        r.fulfill({
          contentType: "image/png",
          body: fs.readFileSync("public/3ctrix-logo-refined.png"),
        }),
    );
    const p = await c.newPage();
    await p.goto(base + "/events/manage");
    await p
      .getByRole("button", { name: /Owner-only editorial fixture/ })
      .click();
    await p
      .getByText("3C Trix picks & ambassador code", { exact: true })
      .click();
    await p.getByLabel("Show in 3C Trix picks", { exact: true }).check();
    await p.getByLabel("Ambassador partnership", { exact: true }).check();
    await p
      .getByLabel("Your recommendation", { exact: true })
      .fill("A short editorial recommendation.");
    await p.getByLabel("Discount code", { exact: true }).fill("Owner20");
    await p
      .getByLabel("Offer", { exact: true })
      .fill("20% off selected passes");
    await p.getByLabel("Code valid until", { exact: true }).fill("2027-06-15");
    await p.getByText("Logo & related post", { exact: true }).click();
    await p
      .getByLabel("Related post URL", { exact: true })
      .fill("https://3ctrix.com/research");
    await p
      .locator('input[accept="image/png,image/jpeg,image/webp"]')
      .setInputFiles("public/3ctrix-logo-refined.png");
    await p.getByRole("button", { name: "Remove logo", exact: true }).waitFor();
    assert.ok(uploaded);
    await p.getByRole("button", { name: "Save changes", exact: true }).click();
    await p.getByRole("status").filter({ hasText: "Published." }).waitFor();
    assert.equal(row.data.editorial.code, "Owner20");
    assert.equal(row.data.editorial.enabled, true);
    assert.ok(row.data.logoURL);
    assert.equal(row.data.postURL, "https://3ctrix.com/research");
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({
      path: `/tmp/3ctrix-picks-owner-${width}.png`,
      fullPage: true,
    });
    await p.getByLabel("Show in 3C Trix picks", { exact: true }).uncheck();
    await p.getByRole("button", { name: "Save changes", exact: true }).click();
    await p.waitForFunction(() =>
      document
        .querySelector(".evm-success")
        ?.textContent?.includes("Published."),
    );
    assert.equal(row.data.editorial.enabled, false);
    assert.equal(publicEvent(row).editorial, undefined);
    assert.equal(row.data.editorial.code, "Owner20");
    await c.close();
    console.log(
      JSON.stringify({
        ownerWidth: width,
        editable: true,
        logoOptimised: true,
        privateDraft: true,
        writes: "mocked-only",
        passed: true,
      }),
    );
  }
} finally {
  await browser.close();
}
