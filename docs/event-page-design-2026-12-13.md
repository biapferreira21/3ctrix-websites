# Individual event page design — 13 December 2026

Event detail pages now lead with three colour-coded cards: When, Where and Tickets. Booking, saving and sharing follow immediately. About and Programme form a second layer; the full speaker list, ticket conditions, index explanation and sources remain available through disclosures.

The design uses the existing cream, lilac, mint and warm gold palette, thin borders, rounded controls and a lightweight animated SVG. Motion respects the operating system's reduced-motion preference. The directory, catalogue records, rankings, authentication and storage are unchanged.

Presentation also distinguishes online attendance from physical venues, past editions from ticket sales, published active discount links from expired offers, and missing details from recorded information. Prices keep real cents and no longer repeat unnecessary decimal zeroes. Date ranges preserve their months and years.

## Validation

- 127 unit tests passed, including six tests for dates, local time, prices, booking links and unknown/online locations.
- TypeScript and the full OpenNext production build passed.
- Chromium interaction checks passed at 320, 360, 768 and 1280 px: calendar links, actual ICS downloads, anonymous save/login, clipboard sharing, speaker disclosure and keyboard focus from the index control.
- Additional 360 px checks passed for an online event, a past edition, an event with unannounced dates and a long title; no horizontal page overflow.
- Reduced-motion and normal-motion rendering checked; the active RISEOFTRIX link is preserved.
- Screenshots reviewed on mobile and desktop. No additional dependency or WebGL payload introduced.

The local Cloudflare worker's outbound networking was unreliable, so pre-deployment browser checks used the actual built worker with a local, read-only snapshot of the public catalogue. Only upstream catalogue reads and anonymous account/rating responses were stubbed. The fixture and its configuration are outside the repository and are not deployed. No test creates users, subscriptions, ratings or plans.

## Production verification

Cloudflare version `fb6b8ffa-2d7c-4e30-98c5-c969822c0bd6` is live on `3ctrix.com`.

Read-only Chromium checks on Lisbon AI Summit (360 px) and Rise of AI (1280 px) passed against the real public site: HTTP 200, hydrated controls, live anonymous account and ratings responses (200), login dialog, calendar link, canonical URL, Event structured data and no page errors or horizontal overflow. The Lisbon registration URL and Rise of AI's RISEOFTRIX discount URL were checked. Test analytics were disabled; no account, rating or subscription was created.
