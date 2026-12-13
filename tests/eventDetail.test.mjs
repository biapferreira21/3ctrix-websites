import test from "node:test";
import assert from "node:assert/strict";
import {
  eventDetailPresentation,
  eventDateSummary,
  eventStartTime,
} from "../src/lib/event-detail.ts";
const base = {
  id: "one",
  name: "Example",
  city: "Lisbon",
  country: "Portugal",
  countryCode: "PT",
  website: "https://example.com",
  format: "In person",
  start: "2027-06-01",
  end: "2027-06-03",
  dateStatus: "confirmed",
  timeZone: "Europe/Lisbon",
  details: {
    venueName: "Conference Hall",
    venueAddress: "1 Example Street, Lisbon",
    ticketURL: "https://example.com/tickets",
  },
};
test("the first glance distinguishes an online event and unknown facts from physical venue directions", () => {
  const online = eventDetailPresentation(
    { ...base, format: "Online" },
    "2026-12-13",
  );
  assert.equal(online.location, "Online");
  assert.equal(online.map, undefined);
  assert.equal(online.venue, undefined);
  const missing = eventDetailPresentation(
    {
      ...base,
      city: "TBA",
      country: "To be announced",
      start: "",
      end: "",
      dateStatus: "tba",
      details: { venueName: "TBA" },
    },
    "2026-12-13",
  );
  assert.equal(missing.state, "Dates TBA");
  assert.equal(missing.location, "Location TBA");
  assert.equal(missing.map, undefined);
  assert.equal(missing.priceLabel, "Price TBA");
});
test("booking preserves an active published code, while expired and unpublished codes cannot become the primary action", () => {
  const editorial = {
    enabled: true,
    ambassador: true,
    code: "EXAMPLE",
    ticketURL: "https://example.com/tickets?discount=EXAMPLE",
    expiresOn: "2027-06-03",
  };
  assert.equal(
    eventDetailPresentation({ ...base, editorial }, "2026-12-13").primaryHref,
    editorial.ticketURL,
  );
  const expired = eventDetailPresentation(
    { ...base, editorial: { ...editorial, expiresOn: "2026-12-12" } },
    "2026-12-13",
  );
  assert.equal(expired.primaryHref, base.details.ticketURL);
  assert.equal(expired.sponsored, false);
  assert.equal(
    eventDetailPresentation(
      { ...base, editorial: { ...editorial, enabled: false } },
      "2026-12-13",
    ).primaryHref,
    base.details.ticketURL,
  );
});
test("past editions do not promote ticket purchases and unsafe registration URLs never become actions", () => {
  const past = eventDetailPresentation(
    { ...base, start: "2026-12-01", end: "" },
    "2026-12-13",
  );
  assert.equal(past.ended, true);
  assert.equal(past.state, "Past edition");
  assert.equal(past.primaryLabel, "Official website");
  assert.equal(past.primaryHref, "https://example.com/");
  assert.equal(
    eventDetailPresentation(
      { ...base, details: { ticketURL: "javascript:alert(1)" } },
      "2026-12-13",
    ).primaryLabel,
    "Official website",
  );
});
test("prices retain real cents, hide expired offers and avoid repeating unnecessary decimal zeroes", () => {
  const e = {
    ...base,
    details: {
      priceFrom: { amount: 712.81, currency: "EUR", validUntil: "2026-12-31" },
    },
  };
  assert.equal(
    eventDetailPresentation(e, "2026-12-13").priceLabel,
    "From €712.81",
  );
  assert.equal(
    eventDetailPresentation(e, "2027-01-01").priceLabel,
    "Price TBA",
  );
  assert.equal(
    eventDetailPresentation(
      { ...e, details: { priceFrom: { amount: 780, currency: "EUR" } } },
      "2026-12-13",
    ).priceLabel,
    "From €780",
  );
});
test("dates are compact without losing the edition year or crossing months incorrectly", () => {
  assert.equal(eventDateSummary(base), "1–3 Jun 2027");
  assert.equal(
    eventDateSummary({ start: "2027-05-30", end: "2027-06-02" }),
    "30 May – 2 Jun 2027",
  );
  assert.equal(
    eventDateSummary({ start: "2026-12-31", end: "2027-01-02" }),
    "31 Dec 2026 – 2 Jan 2027",
  );
  assert.equal(
    eventDateSummary({ start: "2027-06-01", end: "" }),
    "1 Jun 2027",
  );
  assert.equal(
    eventDateSummary({ start: "", end: "" }),
    "Dates to be announced",
  );
});
test("published hours use the venue timezone and never turn a date placeholder into a clock time", () => {
  const e = { ...base, details: { startsAt: "2027-06-01T08:30:00Z" } };
  assert.deepEqual(eventStartTime(e), { time: "09:30", zone: "Europe/Lisbon" });
  assert.deepEqual(eventStartTime({ ...e, timeZone: "Invalid/Zone" }), {
    time: "08:30",
    zone: "UTC",
  });
  assert.equal(
    eventStartTime({
      ...e,
      details: {
        startsAt: "2027-06-01T04:00:00Z",
        endsAt: "2027-06-01T04:00:00Z",
      },
    }).time,
    "Time TBA",
  );
  assert.equal(
    eventStartTime({ ...e, details: { startsAt: "not a date" } }).time,
    "Time TBA",
  );
});
