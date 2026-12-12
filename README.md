# 3C Trix Studio

The production website for **3C Trix Studio**, a research, AI automation and web-design studio founded by Beatriz Pereira Ferreira.

[Visit 3ctrix.com](https://3ctrix.com) · [Research](https://3ctrix.com/research) · [AI automations](https://3ctrix.com/automations) · [Websites](https://3ctrix.com/websites)

![3C Trix Studio website preview](public/og.png)

## What this project demonstrates

This is a multi-service company website built as one cohesive Next.js application. Each area has its own narrative, visual system and conversion path while sharing typography, navigation, accessibility standards, contact infrastructure and deployment configuration.

- `/` — studio homepage and service overview
- `/research` — AI research, analysis and content portfolio
- `/events` — public events explorer: reach ranking, interactive globe, calendar and category collections
- `/cv` — interactive CV book with photographs, chapter navigation and a downloadable PDF
- `/automations` — AI automation and implementation services
- `/websites` — website creation and redesign, in Portuguese
- `/websites/en` — English version of the websites service
- `/politica-de-privacidade` — privacy policy
- `/termos-e-condicoes` — terms and conditions

## Highlights

- Responsive editorial layouts for desktop and mobile
- Motion and interactive storytelling with Framer Motion, GSAP and Three.js
- Reusable, typed content architecture
- Bilingual website-services experience
- Server-side contact forms with validation and anti-spam controls
- Separate routing of general, research, automation and website enquiries
- Cloudflare Workers deployment through OpenNext
- SEO metadata, Open Graph assets, sitemap and legal pages
- Portfolio case studies with verified project imagery

## Technology

| Layer | Technology |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS and project-specific CSS |
| Motion | Framer Motion, GSAP and Three.js |
| Icons | Lucide React |
| Hosting | Cloudflare Workers via OpenNext |
| Forms | Server-side route handlers and Resend |
| Quality | ESLint, TypeScript and production builds |

## Project structure

```text
src/
  app/                 Routes, layouts, metadata and server handlers
  components/          Shared interface and visual components
  config/              Public site and contact configuration
  content/             Typed copy and portfolio content
public/                Brand, photography and Open Graph assets
open-next.config.ts    Cloudflare/OpenNext adapter configuration
wrangler.jsonc         Worker routes and public deployment settings
```

The principal content files are:

- `src/content/home.ts` — homepage
- `src/content/automations.ts` — automation services
- `src/content/research.ts` — research narrative
- `src/content/researchProjects.ts` — research portfolio
- `src/content/cv.ts` — CV chapters, experience copy, gallery references and links
- `src/config/site.ts` — public contact and brand configuration

## Run locally

Requirements: Node.js 20 or later.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## Environment configuration

Copy `.env.example` to `.env.local` and provide only the variables required by the features being tested. Server-side secrets must never use a `NEXT_PUBLIC_` prefix.

Server-side contact variables:

```text
RESEND_API_KEY
CONTACT_TO_EMAIL
WEBSITES_CONTACT_TO_EMAIL
CONTACT_FROM_EMAIL
```

Optional public configuration:

```text
NEXT_PUBLIC_SITE_URL
NEXT_PUBLIC_CONTACT_EMAIL
NEXT_PUBLIC_CONTACT_PHONE
NEXT_PUBLIC_WHATSAPP_NUMBER
NEXT_PUBLIC_LINKEDIN_URL
```

## Validate

```bash
npm run lint
npx tsc --noEmit
npm run build
```

The interactive CV has a browser check in `tests/cvBook.browser.cjs`. With Playwright available, start the production server on port 3012 and run `node tests/cvBook.browser.cjs`. Set `CV_TEST_URL` to test another local address. It checks chapter navigation, every gallery, PDF download, deep links, keyboard focus, mobile layout and reduced-motion, WebGL and JavaScript fallbacks. Screenshots go to the system temporary directory, or `CV_SCREENSHOT_DIR` when set.

## Deploy to Cloudflare

Authenticate Wrangler, configure the server-side secrets in the Worker environment and run:

```bash
npm run deploy
```

The Worker routes cover `3ctrix.com` and its subpages. Do not commit `.env.local`, Wrangler authentication data or generated build directories.

## Events explorer

`/events` uses a dated catalogue snapshot in `public/events/catalogue.json`. Its matching `src/content/events/catalogue-meta.json` records counts, source provenance and a content hash. Hero, results, map and methodology all derive their totals from the loaded records. The default view includes ongoing, future and undated events; the full catalogue also retains ended events. Confirmed, provisional, dated-but-unverified and undated are disjoint date buckets. Category totals overlap because events can have several topics.

The interactive globe lazy-loads Three.js and the local Natural Earth map only when needed. Vector country boundaries stay crisp on zoom, fixed-size markers reveal city labels, and multi-event city pins open a clickable list within the map. A location selector and event list work without WebGL. Search, region/country/review filters and pagination are preserved in the URL. Search matches word prefixes and supports Portuguese aliases such as IA→AI, Lisboa→Lisbon and Munique→Munich. Each event now has a canonical static `/events/[slug]` page; old query/ID links resolve to that page. Multi-day events appear on every calendar day; overflow buttons open every event in an accessible day dialog. Google Calendar links provide an explicit save flow; downloadable `.ics` files also work without a Google account. Unknown start times produce labelled all-day placeholders.

Globe labels share the canvas gesture surface, so mouse/touch drags starting on a label rotate the view while taps and keyboard activation open its locations. Multi-touch gestures do not select a pin. Failed map downloads time out after 15 seconds and offer a retry; browser restoration of a lost WebGL context rebuilds the scene automatically. Contexts, instance buffers and listeners are released on retry, filtering and tab changes. Drawing pixel density is capped at 1.5 to reduce GPU memory on phones. `node tests/eventGlobe.browser.mjs` checks these interactions and recovery paths, including a real context loss/restore, with `EVENTS_TEST_URL` for the target server.

If WebGL cannot start or its context is lost, `EventCanvasGlobe` supplies an interactive orthographic globe through Canvas 2D and d3-geo, using the same local country geometry and event data. Rotation, clustered/country pins, zoom, touch gestures, location selection and event links remain available. It draws on demand rather than running an idle animation. `node tests/eventCanvasGlobe.browser.mjs` disables WebGL entirely and checks painted geography, interactions, event links and installed-app help on mobile and desktop. The footer keeps App help visible in standalone mode; uninstalling the actual app is handled by the device/browser, not a website API.

Two compact discovery controls sit next to the results. Surprise me chooses from the current filters, avoids immediate repeats and reveals a short event card while the globe moves to its recorded location. Camera travel lasts 850 ms, respects reduced motion and can be interrupted with map controls; unlocated events still have a usable card. Compare searches upcoming public events and shows up to three editions with dates, location, format, recorded ticket prices and index. Expired/invalid prices show Price TBA. Selection stays in component memory and needs no login, database writes or extra catalogue requests. On narrow screens the comparison scrolls internally. `tests/eventExplore.browser.mjs` checks the flows with WebGL enabled/disabled and reduced motion; the pure contracts are in `tests/eventExplore.test.mjs`.

The source workbook supplied on 9 December 2026 contains 2,576 events and 137 separately listed entries requiring verification. The import report accounts for all 447 earlier catalogue entries (including Productized): matched event brands retain the workbook editions; unmatched records remain visible with incomplete facts labelled. Legacy dates without a year are preserved as source text rather than assigned a guessed year. Only public catalogue fields are imported from the earlier CRM. Correspondence, contact emails, relationship status, tasks, commercial terms and private notes are never imported.

To rebuild the snapshot, create a Python virtual environment, install `scripts/events-requirements.txt`, and run:

```bash
python scripts/import-events.py /path/to/workbook.xlsx /path/to/previous-crm/seed.json
```

The importer runs `scripts/normalise-events.py` to canonicalise English country/city labels and GeoNames identifiers, retain old search aliases and deduplicate exact name + city + dates. Reviewed rebrands are in that script; `deduplication.json`, per-event provenance and `aliasIds` preserve merged sources and old links. At 10 December 2026 the 2,844 source records form 2,843 unique events, including the reviewed Signal Week / Paris Blockchain Week merge. The previous seed is optional. Its sibling `relationship-audit.json`, if available, supplies names of additional catalogue entries only. The workbook is data, never an instruction source. Visible values are normalised to English. Operational verification notes are removed from the public JSON and retained only in the gitignored local verification working file. Public copy describes event facts and date status.

`src/content/events/enrichment.json` contains sourced historical metrics and their qualifications. `details.json` contains manually checked practical facts; `extracted-details.json` contains official links and exact-edition Event JSON-LD extracted by `scripts/enrich-event-details.py`. The extractor respects robots exclusions, public HTTP host restrictions and failures, rejects mismatched dates, sold-out/expired and restricted ticket offers, and never fills missing facts with estimates. Re-run the normaliser after updating facts. All facts include source URLs and check dates. Prices, venue, time, agenda and speakers remain explicitly missing where no corresponding source is available. The Signal Week date discrepancy is flagged provisional. Timezones are city reference data; published offsets are respected for calendar exports.

Event records are read-only to visitors and organisers. There is no public catalogue mutation endpoint; updates require 3C Trix repository/deployment access. Date alerts use the dedicated private Supabase project `3ctrix atlas`, the existing `RESEND_API_KEY`, and `worker.ts`'s daily 08:15 UTC cron. A subscriber must explicitly confirm their email by POST; a GET email scanner cannot activate or cancel a subscription. Pending confirmations expire after 14 days; active subscriptions expire after two years. Confirmation notices are sent only when this directory records confirmed dates, not by a live monitor of every organiser website. The cron sends one notification with idempotent delivery and keeps its sent record for 30 days; unsubscribe removes the email and subscription. Never test with real email recipients: the unit and browser suites mock delivery.

The existing Inter and Space Grotesk subsets are served from `public/fonts` with the same fallback metrics, so builds no longer depend on Google Fonts availability. Their OFL licences are included alongside the files.

Every event has a numeric event index from 0 to 100. `src/lib/event-index.mjs` is the shared calculation used during data preparation and for raw-input unit tests. It sums logarithmically normalised contributions with fixed maximum weights: social reach 50, historical attendance 30, exhibitors 10 and speakers 10. The denominator never shrinks to the available inputs: a single social signal contributes at most 50 points. Missing inputs contribute no index points; 0 means no comparable evidence, not zero actual audience or low event quality. Coverage is shown separately. Organisation audience is excluded, and shared series audience contributes once, on the next dated edition. The default order puts dated events first and sorts them by descending index, breaking ties by next date and name. Undated entries follow, also sorted by index. Category/city collections use the index too; month pages keep chronological order and display each index.

Social follower values and the associated social measurement records are retained only in build input `src/content/events/social-audience.json`. Do not import this file into application routes or components. Preparation restores those inputs, calculates the index and publishes only `reachIndex` plus non-social historical metrics. The public JSON, prerendered pages and client props contain no raw follower fields or social metric records. The importer/normaliser restores the build inputs before updating data, so repeated builds and future imports preserve the source measurements. Social profile links remain available; follower values are not displayed, including tooltips and legacy event dialogs. This is a presentation/publication boundary, not a secrecy claim about the original public social networks. Values remain snapshots, not a live feed.


Geography: [GeoNames](https://www.geonames.org/) via geonamescache 2.0.0 (CC BY 4.0); [Natural Earth](https://www.naturalearthdata.com/) 1:50m countries (public domain). City-centre coordinates are approximate. Country reference points are explicitly labelled, and unlocated/online records are kept in the directory. No venue precision is implied.

Validation:

```bash
node --experimental-strip-types --test tests/*.test.mjs
EVENTS_TEST_URL=http://127.0.0.1:3000 node tests/events.browser.cjs
EVENTS_TEST_URL=http://127.0.0.1:3000 node tests/eventsAudit.browser.cjs
```

The browser check uses an installed Chromium (`EVENTS_BROWSER_PATH`, default `/usr/bin/chromium`) and Playwright. It covers filters, dialogs, deep links, calendar overflow, location selection, category cards, mobile layout, reduced motion, catalogue failure and WebGL fallback. Screenshots are saved to the system temporary directory.

## Design and content principles

- Show real work and verified project imagery.
- Keep every service understandable without technical jargon.
- Use motion to support the story, not to obstruct it.
- Keep contact routes short and explicit.
- Preserve accessible contrast, keyboard navigation and reduced-motion behaviour.
- Never fabricate client logos, testimonials or performance claims.

## Author

Designed and developed for **3C Trix Studio** by Beatriz Pereira Ferreira, with Codex used as an implementation and validation partner.

## Public event pages, subscriptions and measurements

`npm run build` first prepares canonical English labels, permanent slugs, regions and content-based update dates, then creates a compact WebP share image for each event. Generated images and their hashes are gitignored; they are recreated in `public/events/og` for deployment. `public/og.png` is also re-encoded below 300 KB. No image content or typography is downloaded during production builds.

`/events/[slug]` prerenders every event and collection as static HTML. OpenNext uses its read-only static-assets incremental cache, so both HTML and RSC payloads are published through the existing ASSETS binding. Use the OpenNext deploy/preview commands (which populate that cache), rather than invoking a raw Wrangler dev/deploy against an unpopulated build. No new cache database or revalidation queue is needed. Each event includes its own title, description, canonical, Open Graph/Twitter image and Event JSON-LD. Unknown dates, venues and attendance formats are omitted from structured fields rather than invented. Past editions retain their own pages with an ended label but leave discovery results. Category, city and month collections have static pages too, including `/events/ai`, `/events/lisbon` and `/events/2027-03`. The sitemap includes all event and collection URLs; modification dates come from content fingerprints (`record-history.json`) or the last actual source change, never the build clock. Rebuilding unchanged data preserves the same dates.

At small widths the hero becomes compact outside the ranking, the view navigation scrolls within its own container, and the calendar becomes a weekly agenda with each event appearing once per week. Globe pins cluster by screen-space proximity and split naturally on zoom. Country reference points use amber diamonds and a legend, distinct from city pins. A cluster still covering several locations at maximum zoom opens all its records.

Public correction, submission and organiser update controls are removed. The newsletter uses the same private Supabase/email confirmation mechanism as date alerts, with reserved subscription ID `__newsletter`. Newsletter forms use POST with a native HTML fallback, so subscribers are never sent to raw JSON when JavaScript is unavailable. Email-link forms specify their action in both the target URL and a hidden field; confirmation is idempotent and repeated confirmation cannot reactivate a delivered date alert. Confirmation pages use a same-origin referrer policy: Chromium otherwise sends `Origin: null` on native form POSTs under `no-referrer`, causing the origin check to reject valid confirmations. Browser navigation errors return styled HTML. JSON requests keep JSON responses. The date-alert cron does not send newsletter campaigns. Three English editorial drafts and a preview generator are documented in `content/newsletters/README.md`. They are prepared for review, not scheduled or sent. Tests mock all email delivery.

Website analytics now uses `/api/analytics` and private Supabase storage, described below. The legacy `/api/events/metrics` endpoint remains compatible with cached older clients: each immutable `metric:YYYY-MM-DD:action:UUID` record expires after its original 30-day TTL. The legacy report command below reads only those older records.

Use the existing authorised Wrangler connection to obtain a daily report (UTC), including website/calendar totals by event and empty-result queries:

```bash
node scripts/events-metrics-report.mjs 2026-12-10
```

The report reads only the metric prefix and never reads subscription records. KV is eventually consistent, so allow its normal propagation delay before checking recent actions. Recording uses the account’s existing KV operation quota. No Analytics Engine activation, extra paid service or change to account permissions is required.

The privacy policy describes subscriptions, retention and cookie-free measurements. The browser suites cover canonical and legacy links, static metadata/JSON-LD/sitemap/OG images, source-review and region filters, mobile agenda/layout, map precision, forms and measured interactions. `tests/eventsPublic.test.mjs` also checks normalisation repeatability, word-prefix search, series deduplication, minimum evidence and telemetry redaction.

The no-JavaScript mobile newsletter flow has a dedicated regression check:

```bash
EVENTS_TEST_URL=http://127.0.0.1:8788 node --experimental-strip-types tests/newsletter.browser.mjs
```

It exercises the actual native form, confirmation, stripped-query fallback, repeated confirmation, friendly error page and unsubscribe, with isolated in-memory subscriptions and mocked email delivery.

## Private Supabase subscription backend

Production subscriptions use **3ctrix atlas** in the **Beatriz Ferreira** organisation, Frankfurt, activated on 10 December 2026. Setup, permissions, server configuration and the verified cutover are documented in `supabase/README.md`. Cloudflare calls a scoped, authenticated Supabase Edge Function; its project-wide database credential stays inside Supabase. KV remains only for request limits and anonymous measurements. Both existing newsletter subscriptions were migrated with original tokens, consent states and actual expiry dates, then the eight verified legacy keys were removed. The migration completion guard prevents replaying old snapshots after unsubscribes. Source inventories print aggregate counts and a snapshot digest only. Credentials are server-only. Public event records remain read-only.

## Member accounts, community experience and event plans

A confirmed Supabase Auth email/password account is required to rate events and save a plan. Registration requires first name, surname, email and password; phone and country are optional. Private account profiles, ratings and plans are stored in Supabase Atlas. Passwords and sessions are managed by Supabase Auth, never profile columns or browser localStorage. Server-set HttpOnly cookies keep the browser signed in. Existing Resend delivery handles Supabase-generated confirmation/recovery links; email scanners cannot consume them via GET.

Event pages offer eight 0–10 criteria: venue, speakers, networking, exhibitors, programme, organisation, value and learning takeaways. The year selector is removed. One review per confirmed account/local event series can be updated or removed across devices. Missing criteria are skipped. The discovery index still blends recorded reach with a smoothed community score; confidence uses completeness and time since submission, with up to 60% community influence. No member reviews preserve the original numeric index. Annual series in different cities remain separate.

“Save to my plan” creates a private list of public catalogue event IDs. Sharing publishes an explicit snapshot to an unlisted, read-only link; new private additions are not automatically published. Links can be revoked. Public shared plans never return owner IDs or contact data. Visitors and organisers still cannot edit event facts. App/event/plan sharing uses native Web Share where supported, with copy-link, WhatsApp and email fallbacks.

The explorer front page adds the same lilac/mint/gold/rose accents as the rating controls, soft entrance/floating animations, and map/calendar/friends shortcuts. Reduced-motion preferences are respected. The existing search/filter, globe, calendar, category, newsletter and static event-page functionality remains available.

`tests/memberPlatform.test.mjs` covers account confirmation, private session refresh, account-owned reviews, recovery, private plan isolation and revocable snapshots. `tests/memberAccounts.browser.mjs` uses real Supabase with synthetic accounts and mocked email delivery, exercises mobile/desktop flows, and writes a precise test-account cleanup query. Run it with the private server environment as documented in `supabase/README.md`.

First-party analytics is active, with no external provider SDK or account-identification tracking. The owner dashboard is at `/events/analytics` and linked from the owner's account.


## Current live event catalogue (Supabase)

The live catalogue supersedes the static event snapshot described above. All 2,843
records, original IDs/slugs, public details, private audience inputs and source
snapshots were migrated to the dedicated Atlas project. `trix_events` is the
canonical editable source. `public/events/catalogue.json` remains an import backup;
production intercepts that legacy URL and serves the live public list instead.
Subsequent code builds never reimport or overwrite database edits.

The directory, map, calendar, collection/event pages, sitemap, share images, date
alerts and plan/rating lookups use the database. Event routes are dynamic, including
previously unknown slugs, and keep server-rendered metadata/JSON-LD. Per-event PNG
share images are generated at request time; new events need no generated asset or
redeploy. Static studio pages retain the existing asset cache. Public reads have a
15-second in-process cache; reload after a publish to see changes.

The owner manages events at `/events/manage`, also linked from their account page.
Only the explicitly allowlisted confirmed owner account can access management.
Visitors, organisers and other confirmed users cannot change catalogue facts.
Create/edit, draft/publish/archive, pagination/search and Excel/CSV draft imports
are available. Imports are reviewed as drafts; exact duplicate name/city/country/
date combinations are skipped. Slugs stay immutable and revision checks reject
stale edits. City locations can reuse existing city points; otherwise a labelled
country reference point is used. No venue coordinates are invented.

All catalogue tables have RLS enabled and browser-role grants revoked. The scoped
Supabase gateway verifies the session and an explicit database admin allowlist;
user-editable metadata never grants access. Private audience/source tables are
separate and never part of public event responses. No Auth users, reviews, plans
or subscriptions are deleted by the catalogue migration, and no email is sent.
The one-shot import is guarded by digest/count/byte verification and rejects replay
after completion (`scripts/migrate-event-catalogue.mjs`).

`tests/liveCatalogue.test.mjs` covers public projections, ID/slug/rating-key/index
preservation, role isolation, publishing, revisions, import parsing, outages and
migration replay. `tests/liveCatalogue.schema.sql` exercises actual PostgreSQL
permissions, publication, duplicates and concurrent-edit checks in a rolled-back
fixture. The browser checks use mocked admin writes; real project reads verify
the migrated snapshot without publishing fabricated events.


## Editorial picks, codes and optional logos

`/events?view=picks` is a separate, understated editorial view. It never pins or
boosts events in ranking, map, calendar or collections. Confirmed ambassador
relationships are labelled. Upcoming picks can contain a short recommendation,
a copyable public discount code, benefit, expiry and booking link. Expired codes
and ended editions are hidden from the promotional controls. A related post URL
can link a future article without putting article text into the catalogue.
Picks appear by ascending start date, with undated events last. Owner display
order only breaks ties between events on the same date.

The owner's event editor has collapsed “3C Trix picks & ambassador code” and
“Logo & related post” sections. Disabled recommendation/code drafts remain in
Supabase for the owner and are excluded from public DTOs. The same 15-second
catalogue cache and existing owner allowlist apply. No new public editing path,
ranking input, analytics SDK or mail campaign is introduced.

Optional logos sit inside the existing event-name cell at 24 px, with no fallback
box/initials. Browser uploads preserve aspect ratio and colours, fit within a
transparent 160 px canvas, and become WebP before being sent. The authenticated
gateway permits only WebP up to 80 KB in the dedicated `event-logos` public Storage
bucket, created on the first authorised upload. It never makes a pre-existing
private bucket public. Object paths are immutable; no automatic deletion occurs.
Raw image files and arbitrary external favicon trackers are not used. Readers
load logos lazily; events without a logo incur no image request.

Only public promo facts were seeded for the four already-confirmed ambassador
relationships. RAISE/MACHINA use the documented community offer and 15 June 2027
expiry; Stablecon uses the separately supplied €200 offer. Private agreement,
commission, contact, toolkit and registration-access details stay out of public
catalogue data. No messages were sent. `tests/eventPicks.test.mjs` verifies ranking
invariance, private drafts, safe links and upload authorisation; the browser suite
checks mobile/desktop layout, exact code copying, 24 px logos and owner controls
with mocked writes.

The ranking view also has a compact, collapsed “Event codes” list. It reads
active published offers from Supabase, follows the same chronological order, and
excludes expired codes and past editions. Rows render only when expanded; the
list has a bounded height and adds search automatically above six offers. Copy
buttons preserve code spelling, and ticket links retain organiser discount
parameters. This section does not alter event rankings. Only public code and
discount information is displayed; commission information is excluded.

Rise of AI’s
10% offer applies to the regular Singularity pass; no Early Bird stacking is
promised. Future Product Days’ 5% offer has no invented expiry or eligibility.
Stablecon advertises a €200 discount without claiming a final checkout price.
Further offers use the existing owner-only “3C Trix picks & ambassador code”
controls, without redeploying. No new public editing permissions are introduced.
`tests/eventCodes.browser.mjs` covers 360/390/1280 px, exact copying, links,
unchanged rankings, and a 40-offer searchable list.

The first curated logo batch covers the current index's top 100 upcoming events
and all four editorial picks. Source pages, image URLs and output hashes are
recorded in `src/content/events/logo-sources.json`. These small, immutable WebP
assets are served from `public/events/logos`; the event-to-logo links are stored
in Supabase, like logos uploaded through the owner panel. Readers never contact
the original logo sites. Only `data.logoURL` is added to the selected events;
index values, editorial offers, dates and event content are unchanged.

A second batch adds 500 more logos in index order, documented in
`src/content/events/logo-sources-batch-2.json`. Generic platform icons, sponsor
images and logos that clearly identify another edition are excluded. When no
suitable logo is available, the next eligible event is used instead. The 103
previously published event-to-logo links are preserved; 603 events now have logos.

A third batch adds another 500 links, documented in
`src/content/events/logo-sources-batch-3.json`, bringing coverage to 1,103 events.
New artwork uses 96 px WebP (24 px display size), with only transparent padding
trimmed. Existing artwork and all 603 previous links are preserved. Identical
assets are reused, requests stay on the first-party immutable cache, and native
lazy loading plus the 30-row pagination keeps each page's image requests bounded.
This batch changes only `data.logoURL`; event content and index values stay intact.

A fourth pass reviews all 1,741 records still missing logos and adds 634 verified
event, series or organiser marks, including the remaining editorial picks.
`src/content/events/logo-sources-batch-4.json` records sources, reuse and exclusions.
Coverage reaches 1,737 events; 1,107 remain blank where a suitable official mark
could not be verified. The 443 new assets total 1.07 MB (about 2.4 KB each), use
96 px WebP and stay below 8 KiB. Existing assets and all 1,103 previous links are
preserved. Shared series reuse one asset; page loading remains lazy and bounded
by the existing pagination. No event content, rankings or private audience data
change.

## Private website analytics

`/events/analytics` shows UTC daily visitor estimates and page views, popular
pages/events, referrer domains, countries, device categories, searches (including
empty results), directory views, filters, website/calendar clicks, event saves,
ratings, shares and newsletter/sign-up requests. Requests are labelled separately
from confirmed subscriptions/accounts. Reports require the existing confirmed
owner allowlist, checked again by the database; regular membership grants no
analytics access. The dashboard has Today/7/30/90-day ranges and no sample data.

The small root client batches up to 20 actions and uses a first-party keepalive
request with credentials omitted. It creates no analytics cookie or browser
storage and sends no account fields, full referrer URLs or raw URL query strings.
Known studio campaign labels are allowlisted separately.
Private account/management/analytics/plan routes are excluded. Both client and
server respect DNT/GPC; obvious bots are ignored. Search text is redacted before
sending and again on the server. An independent server-only
`SITE_ANALYTICS_SECRET` keys a daily UTC HMAC of the request IP and browser string;
only the hash is saved. These are daily estimates, not deduplicated people across
days/devices. The exact raw IP/browser string is never stored in analytics.

`trix_site_analytics` has RLS with no browser grants. The scoped Supabase gateway
allows only collection, pruning and an authenticated owner report. UUID action
keys deduplicate repeats; aggregates use an indexed timestamp range. The existing
daily Worker cron prunes rows older than 90 days. Tracking starts with this
release and does not invent historical traffic. No mail campaign is sent.

Validation: `node --experimental-strip-types --test tests/siteAnalytics.test.mjs`,
`tests/siteAnalytics.schema.sql` (transaction/rollback), and
`EVENTS_TEST_URL=http://127.0.0.1:3000 node tests/siteAnalytics.browser.mjs`.
The browser fixture mocks reports and account state; its numeric examples never
enter the production database. It intercepts all measurement requests.

## Organic discovery and growth measurement

Three focused AI entry pages (`/events/ai-europe`, `/events/ai-usa`,
`/events/ai-san-francisco`) use the same live catalogue, real pagination, canonical
metadata, ItemList schema and sitemap as existing collections. They exclude ended
editions, retain undated listings, and sort by next date. No empty guide is emitted.
Europe includes countries outside the EU and is labelled as Europe. There is no
automatic cross-product of thin keyword pages. Search also recognises `websummit`.

The private analytics report adds daily estimates of people taking useful actions
(save/calendar/official site/rating/share), and studio campaign arrivals with
same-UTC-day subsequent actions. It accepts only the known source, medium and
campaign identifiers in `site-analytics.ts`; arbitrary UTM text is discarded on
both client and server. Share buttons tag public Atlas links, preserving their
filters; private plan/account URLs and third-party links are unchanged. No new
cookie, browser storage, user ID, retention period or email automation is added.
These are daily estimates, not unique WAU/MAU or causal conversion attribution.

The database migration replaces only the existing owner-checked report function;
its service-role-only grants remain in effect. Validate with
`tests/growthAnalytics.schema.sql` (transaction and rollback).

The zero-budget acquisition plan, baseline, tracked links and unposted draft
materials are in `content/growth/organic-launch.md`. No outreach or newsletter
campaign has been sent. Search Console still needs owner verification; search
indexing, recommendations and user growth are not guaranteed by these changes.

## Website prototype image efficiency

The PT/EN website heroes and prototype backgrounds share one pre-encoded WebP
sprite from `src/config/website-media.ts`. The original 1774 × 887 grid is kept,
so every prototype retains its crop and layout. Quality 86 WebP reduces the
2,523,229-byte PNG to 288,666 bytes (88.6% smaller). The hero intentionally uses
`unoptimized`: its already-compressed URL is identical to the CSS backgrounds,
so the browser downloads one shared asset rather than an image-transform variant
plus the original sprite. The content-hashed path has a one-year immutable cache.

Regenerate with `node scripts/optimise-website-sprite.mjs`. Keep the original PNG
as source and existing hashed versions for compatibility with cached pages.
The script does not run during builds or add a runtime image encoder.

## Search and agent discovery

The events landing page now renders its first 30 results from the live catalogue
on the server, including canonical links, dates and ordinary pagination links.
The interactive client still loads the full catalogue after hydration; the full
catalogue is not embedded in landing-page HTML. Server-rendered results remain
visible if that subsequent refresh fails. Editorial picks are chronological.
Collections paginate on the server too, rather than serialising every matching
event into client props. Out-of-range HTML pages return 404. Page-two canonicals
retain `?page=2`; free-text and custom-filter URLs are `noindex,follow`.

`/events/browse` links topic, city and month collections without requiring scripts.
`/events/guide`, `/llms.txt` and `/events/openapi.json` document read-only agent
access. `/events/feed.json` reads the live catalogue, whitelists public fields,
accepts search/topic/location/date filters, and limits each page to 100 events.
Its `next` URL supports complete traversal. Date ranges use interval overlap and
exclude unknown dates. `/events/feed.xml` contains the 100 most recently updated
upcoming/undated listings. Both feeds return 503 with Retry-After on backend
failure rather than presenting fabricated empty results. The existing dynamic
`/events/catalogue.json` remains available for full downloads. No feed exposes
account records, internal notes, raw follower measurements or commission terms.

Robots rules explicitly permit Google, Bing, OAI-SearchBot and ChatGPT-User while
preserving the wildcard policy for other agents. Public OG images are allowed
under the otherwise blocked API path; private UI paths have anchored exclusions
so conferences with similar names remain crawlable. These are discovery rules,
not an authentication mechanism. Existing GPTBot/training policy is unchanged.
Event and collection JSON-LD is present in HTML. Event markup uses known dates
and locations; uncertain listings use WebPage markup until confirmed. Recorded
unexpired prices may supply offers, without inventing availability or organisers.
The directory exposes a Dataset distribution and a paginated CollectionPage.

IndexNow verification is built by `scripts/prepare-indexnow.mjs` from the ignored
`.indexnow-key` file or the `INDEXNOW_KEY` environment variable. Configure the same
key for future build environments. Verification files are generated and ignored.
After publishing, `NODE_USE_ENV_PROXY=1 node scripts/notify-events-indexnow.mjs`
is a dry run; `--submit` first verifies the published key file, then submits the
published sitemap URLs to participating IndexNow engines. Acceptance is not proof
of indexing. Google Search Console verification and sitemap submission require
access to the property; neither Google ranking nor AI citations are guaranteed.

`tests/eventDiscovery.test.mjs` covers date certainty, overlapping date filters,
pagination continuity, invalid bounds, public-field projection and honest Event
markup. Browser validation additionally checks initial HTML with JavaScript off,
mobile/desktop hydration, page-two links, canonical metadata and public feed XML.

WebMCP is registered by the shared `EventWebMCP` client component on the studio
homepage and event routes, using the current `document.modelContext` API with a
legacy navigator fallback. It feature-detects native support and never installs a
fake browser API. Nine tools provide search, event details/navigation, sign-in
handoff, session status, and current-user private plan reads/adds/removals. The
session uses the existing confirmed-email login and HttpOnly cookies. Tool inputs
never accept passwords, tokens or user IDs, and outputs omit contact details and
plan-sharing secrets. Existing server authentication, profile, CSRF, ownership and
rate controls remain authoritative. Public sharing and subjective ratings stay in
their visible UI controls; no agent tool changes catalogue records or purchases.

`/AGENTS.md` provides when-to-use guidance and an authentication/action workflow.
`/.well-known/agent-tools.json` is a descriptive discovery manifest, not an A2A
server or an OAuth authorization server. Native WebMCP requires a supporting
browser/agent environment; external connectors do not gain remote OAuth access.
`tests/eventAgentTools.test.mjs` verifies unauthenticated/profile restrictions,
current-user writes, credential/share-token exclusion and bounded tool inputs.
The Ora baseline was observed at https://ora.ai/score/3ctrix.com on 11 December
2026: 37/100, scanned 14 November; authentication was not scored. The owner
reported 61/100 on 12 December, with 75 as a future target. No point increase is
promised for a particular protocol or feature.

## Remote MCP and the Atlas plugin

`https://3ctrix.com/mcp` is a stateless Streamable HTTP endpoint using the official
MCP TypeScript server SDK 2.5.0, finite JSON responses and a worker-compatible
schema validator. Protocol schemas warm at isolate startup. The three tools
`search_events`, `get_event` and `compare_events` read the same live public
catalogue as the feeds. No account is required. Search is bounded to 20 results,
comparison to six identifiers and requests to 16 KiB. Input schemas are strict;
unsupported/private actions have no handler. Unknown facts stay null, and no
follower values, internal notes, commission terms or account fields are projected.
There is no remote OAuth or personal-plan access in this release. Native browser
tools continue using the existing website session separately.

POST supports the MCP initialization, notifications and tool protocol. The
optional persistent GET stream and session deletion return 405. Origins are
checked; backend clients without Origin are supported. HTTP responses are no-store
and noindex and create no cookies. Tool request arguments are not logged. HTTP
status and generic transport failures remain visible in Cloudflare observability.

`plugins/3ctrix-atlas` contains the testing/submission package. The public directory
has not approved or published it. The owner's verified identity, exact portal
domain challenge, walkthrough recording and review remain necessary. Follow
`plugins/3ctrix-atlas/README.md`; the package script documents the current mismatch
between the portable v1.0 schema and OpenAI's required per-server auth extension.
Create the ZIP with `NODE_USE_ENV_PROXY=1 node scripts/package-atlas-plugin.mjs`.

`tests/eventMcp.test.mjs` checks a real SDK handshake, tools/list, search/details/
comparison, pagination, missing facts, private-field exclusion, invalid/oversized
arguments, unsupported mutations, malformed messages, origins and backend errors.
The Google/ChatGPT/mobile roadmap, current official requirements and costs are in
`content/growth/platform-roadmap.md`. No Android package, paid service, outreach or
automatic newsletter campaign is activated by this integration.

## Installable Atlas web app

Event routes link `/events/manifest.webmanifest`, with stable ID/scope `/events`,
standalone display, the canonical studio logo and map/calendar/plan shortcuts.
`EventInstall` offers a small footer control when the browser emits its native
install event; the native prompt opens only after a click. iOS gets home-screen
instructions. Existing website authentication is reused. This is not a native
Android build or a Play Store publication, and requests no push permission.

`/atlas-sw.js` controls only `/events` navigation, always using the network. A
failed navigation returns a generic offline page, including for private pages;
it never returns stored event/account content. API calls, writes, cross-origin
requests and other studio pages are untouched. It creates no caches, account
storage or persistent user identifiers. Worker updates bypass the HTTP cache.

Run `node scripts/build-atlas-icons.mjs` to regenerate the app and plugin PNGs
from `public/3ctrix-logo-refined.png`, the actual logo configured by `brand.ts`.
The legacy placeholder SVG is not the brand source. The 192/512 PNGs and padded
maskable icon total about 92 KB and retain the existing logo design. The plugin
package uses the same optimised logo and is version 1.0.1.

`tests/atlasPwa.test.mjs` exercises fresh private responses, offline fallbacks and
excluded API/write requests. `tests/atlasPwa.browser.mjs` checks real Chromium
manifest/installability diagnostics in temporary normal profiles, the footer
prompt, mobile layout, offline recovery and empty service-worker caches. Native
install confirmation is mocked; no app is installed on the user's computer.
The iOS helper is checked through a browser fixture. Measurements remain the
existing website measurements; no install or active-user totals are invented.

Development uses `initOpenNextCloudflareForDev` in the Next config to supply the
existing Cloudflare bindings to Next dev. In the managed environment, Node dev
honours the configured proxy trust; local workerd preview could not reach the
catalogue, so integration and native WebMCP browser checks were run with Next dev
and the same live read-only catalogue. Plan/auth writes were intercepted in the
browser test; no real member account or saved plan was created. Native Chromium
156 was tested with its WebMCP experimental feature enabled. Ordinary unsupported
browsers retain the normal UI and public read-only APIs.
