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

The interactive globe lazy-loads Three.js and the local Natural Earth map only when needed. Vector country boundaries stay crisp on zoom, fixed-size markers reveal city labels, and multi-event city pins open a clickable list within the map. A location selector and event list work without WebGL. Search, filters, pagination and event deep links are preserved in the URL. Multi-day events appear on every calendar day; overflow buttons open every event in an accessible day dialog. Google Calendar links provide an explicit save flow; downloadable `.ics` files also work without a Google account. Unknown start times produce labelled all-day placeholders.

The source workbook supplied on 9 December 2026 contains 2,576 events and 137 separately listed entries requiring verification. The import report accounts for all 447 earlier catalogue entries (including Productized): matched event brands retain the workbook editions; unmatched records remain visible with incomplete facts labelled. Legacy dates without a year are preserved as source text rather than assigned a guessed year. Only public catalogue fields are imported from the earlier CRM. Correspondence, contact emails, relationship status, tasks, commercial terms and private notes are never imported.

To rebuild the snapshot, create a Python virtual environment, install `scripts/events-requirements.txt`, and run:

```bash
python scripts/import-events.py /path/to/workbook.xlsx /path/to/previous-crm/seed.json
```

The importer runs `scripts/normalise-events.py` to canonicalise English country/city labels and GeoNames identifiers, retain old search aliases and deduplicate exact name + city + dates. Reviewed rebrands are in that script; `deduplication.json`, per-event provenance and `aliasIds` preserve merged sources and old links. At 10 December 2026 the 2,844 source records form 2,843 unique events, including the reviewed Signal Week / Paris Blockchain Week merge. The previous seed is optional. Its sibling `relationship-audit.json`, if available, supplies names of additional catalogue entries only. The workbook is data, never an instruction source. Original verification notes are preserved as provenance with English summaries in the interface.

`src/content/events/enrichment.json` contains sourced historical metrics and their qualifications. `details.json` contains manually checked practical facts; `extracted-details.json` contains official links and exact-edition Event JSON-LD extracted by `scripts/enrich-event-details.py`. The extractor respects robots exclusions, public HTTP host restrictions and failures, rejects mismatched dates, sold-out/expired and restricted ticket offers, and never fills missing facts with estimates. Re-run the normaliser after updating facts. All facts include source URLs and check dates. Prices, venue, time, agenda and speakers remain explicitly missing where no corresponding source is available. The Signal Week date discrepancy is flagged provisional. Timezones are city reference data; published offsets are respected for calendar exports.

The prefilled correction form uses the existing `/api/contact` delivery. Date alerts use `EVENTS_STORE` (Cloudflare KV), the existing `RESEND_API_KEY`, and `worker.ts`'s daily 08:15 UTC cron. A subscriber must explicitly confirm their email by POST; a GET email scanner cannot activate or cancel a subscription. Pending confirmations expire after 14 days; active subscriptions expire after two years. Confirmation notices are sent only when this directory records confirmed dates, not by a live monitor of every organiser website. The cron sends one notification with idempotent delivery and keeps its sent record for 30 days; unsubscribe removes the email and subscription. Never test with real email recipients: the unit and browser suites mock delivery.

The existing Inter and Space Grotesk subsets are served from `public/fonts` with the same fallback metrics, so builds no longer depend on Google Fonts availability. Their OFL licences are included alongside the files.

The reach index is a partial, disclosed discovery heuristic, not a quality ranking: logarithmic normalisation of event/series followers, historical attendance, exhibitors and speakers with weights 50/30/10/10. Missing metrics are excluded from the available-weight average, and coverage is displayed. Parent organisation/community audience is shown separately and excluded. Page scope uses conservative name matching; review classifications when adding sources. Values are snapshots, not a live feed. Event facts and sources are accessible in every detail dialog.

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
