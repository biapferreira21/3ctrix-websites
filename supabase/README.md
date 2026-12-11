# Private event subscriptions on Supabase

Dedicated project: **3ctrix atlas** (`jvvixaznbjjssghghicw`), organisation **Beatriz Ferreira** (`sclgirgpywyrtgqdmfpf`), Frankfurt (`eu-central-1`). Created on 10 December 2026 on the Free plan. It is separate from the AlphaVote project. Production cutover completed and verified on 10 December 2026.

## Model and permissions

Apply `migrations/202612100001_event_subscriptions.sql` to the dedicated project. `trix_event_subscriptions` stores email, event/newsletter topic, consent state, timestamps, expiry, token mappings and an optional preferences object for later features. `__newsletter` denotes the editorial newsletter; all other event IDs are independent, one-off date alerts. No newsletter is sent by the date-alert task.

RLS is enabled. Both anonymous and authenticated browser roles have their grants revoked and no access policies. Only server-side service credentials can access subscriptions. Public event editing remains disabled; this is not a public event catalogue table. Confirmation/unsubscribe changes use conditional updates/deletes and cannot recreate a deleted subscription. Deduplication is enforced by database constraints, including email/topic uniqueness. Confirmation still requires an explicit POST; GET email scanners do not activate or remove subscriptions.

`trix_subscription_migrations` contains only a source digest/count and migration timestamps. Its completion guard prevents replaying the old KV snapshot after people have unsubscribed. A partially completed migration can only resume the same frozen source.

## Server configuration

Use Cloudflare server secrets or a private local environment file, never `NEXT_PUBLIC_*`, client components, Git or chat:

- `SUPABASE_SUBSCRIPTIONS_GATEWAY`: `https://jvvixaznbjjssghghicw.supabase.co/functions/v1/trix-subscriptions`.
- `SUPABASE_SUBSCRIPTIONS_TOKEN`: a random 256-bit server-to-server credential, held only in Cloudflare secrets and the private migration environment.
- Optional direct REST setup instead: `SUPABASE_URL` plus `SUPABASE_SERVICE_ROLE_KEY`. A publishable key is not sufficient. Production uses the scoped gateway, so Cloudflare does not hold a project-wide Supabase key.
- `SUBSCRIPTIONS_STORAGE`: absent or `kv` preserves the current backend; `maintenance` pauses subscription requests and the date-alert task; `supabase` selects the database.

`EVENTS_STORE` remains bound for short-lived rate limits and anonymous website metrics. With the database active, subscriber records and their token mappings are stored in Supabase, not newly written to KV. Configuration/database failures return an error; they never silently switch back to stale KV data.

The Edge Function accepts only authenticated server requests to the explicit subscription/rating resource allowlist. Newsletter storage uses `trix_event_subscriptions` and `trix_subscription_migrations`; the community-rating resources are described below. It denies browser-origin requests, exposes no CORS, restricts methods/query parameters, suppresses upstream errors and never returns its Supabase key. `verify_jwt` is false because the function authenticates its own 256-bit key using a constant-time comparison of its SHA-256 digest. The project key stays in Supabase's injected environment (modern secret keys preferred, legacy service-role fallback).

Function source is in `functions/trix-subscriptions`. Deployment additionally requires an ignored `auth-config.json` containing only `{ "tokenHash": "<64-character SHA-256 digest>" }`. Generate a fresh 32-byte base64url token securely, configure its digest, deploy the function, and put the raw token only in Cloudflare's server secret. Never commit or print the raw token. To rotate, pause subscriptions, replace the hash/function and matching Cloudflare token, verify the connection, then resume.

The intentionally policy-free RLS tables produce informational `rls_enabled_no_policy` notices: no browser access is intended. Grants are also revoked from `anon` and `authenticated`.

Resend remains the mail transport. Moving storage does not create campaigns or authorise an editorial send.

## Cutover

1. Connect the Supabase account and create a dedicated 3C Trix project in the intended region/plan. Confirm its identity before applying SQL. Do not incur an unapproved paid plan.
2. Apply the migration and verify that unauthenticated/browser-role requests cannot read or change either table. Configure the private server credentials in Cloudflare.
3. Build/deploy the compatible application with the KV backend still selected. Check normal subscription/confirmation/unsubscribe behaviour.
4. Set the **live Worker** storage mode to `maintenance`. Wait for in-flight requests and KV propagation to settle. Take two source inventories with identical digests at least 60 seconds apart before the final snapshot. New requests receive a readable retry message; do not pretend they were accepted.
5. Run the inventory/migration from the repository with authenticated Wrangler. Output is aggregate-only; records remain in memory and temporary private CLI logs are removed. A dry run performs no database writes:

   ```bash
   node --experimental-strip-types scripts/migrate-event-subscriptions.mjs
   ```

   With writes paused on the live Worker, securely provide the database credentials and set the local migration environment to `SUBSCRIPTIONS_STORAGE=maintenance`, then run with `--apply`. Set `SUBSCRIPTIONS_MIGRATION_DIGEST` to the stable inventory digest to reject an intervening change. The local flag is a guard, not a way to pause the live site. The migrator preserves record IDs, states, original unsubscribe tokens, confirmation hashes and actual KV expiry dates. Unknown historical confirmation timestamps remain NULL. It verifies the imported records before marking the one-shot migration complete. No emails are sent and no KV records are automatically deleted.
6. Switch the live Worker to `supabase` only after verification. Validate existing confirmation/unsubscribe links, duplicate signup handling and the date-alert task. Update the privacy notice to identify Supabase as the subscription processor and retain Cloudflare for site hosting/rate limits/anonymous metrics.
7. Complete the move by removing the **verified legacy subscription keys only** from KV (`alert:<id>`, the record's `email-event:` and `confirm:` keys, and `unsubscribe:<hash>`). Do not clear the namespace or delete rate/metric keys. Do not leave a second live email store behind after cutover: withdrawal/deletion must apply to the remaining stored copies too. The migrator implements this guarded cleanup with `--cleanup` and local `SUBSCRIPTIONS_STORAGE=supabase`: it requires the completed migration ledger and the identical source digest before removing any keys. Verify that no legacy email records remain before calling the migration complete.

Never replay a completed migration. Never roll back by simply changing the flag to `kv` after database writes begin: that can lose new signups or restore unsubscribed people. A rollback requires pausing writes, reconciling the current database state back to KV (including removals and original expiries), and verifying it before switching.

## Checks

```bash
node --experimental-strip-types --test tests/*.test.mjs
npm run lint
npx tsc --noEmit
```

The repository tests mock Resend and the Supabase REST boundary; no real recipient is emailed. Tests cover both storage backends, explicit confirmation, duplicate requests, one-off date alerts, deletion, expiry mapping and fail-closed configuration. The SQL has also been applied twice to an isolated PostgreSQL 17 database and checked with `tests/subscriptions.schema.sql` for duplicate prevention, server access, RLS and browser-role isolation. Run that fixture only in a disposable test database with Supabase-equivalent `anon`, `authenticated`, and `service_role BYPASSRLS` roles; it creates/deletes dummy data.

The native mobile browser test can also use the actual private Supabase gateway, with a unique `example.invalid` test address and mocked email delivery:

```bash
SUBSCRIPTIONS_BROWSER_SUPABASE=1 NODE_USE_ENV_PROXY=1 node --env-file=/path/to/private-server.env --experimental-strip-types tests/newsletter.browser.mjs
```

It checks confirmation, cancellation and database state, then removes any remaining test subscription. Never run this with a real recipient or replace the mocked Resend transport.

## Verified production cutover — 10 December 2026

- Supabase project status: `ACTIVE_HEALTHY`, Free plan, Frankfurt. No paid plan was activated.
- Cloudflare Worker: `03d445b9-e73a-4936-bd86-6a5d7446c82d`, deployed at 100%, with both `3ctrix.com` routes and the existing daily cron retained. Server storage mode is `supabase`.
- Writes were paused using the deployed maintenance mode. The frozen inventories matched before import; the final snapshot was read after more than 60 seconds of stability.
- Migrated **2 newsletter records**, **1 active and 1 pending**, preserving IDs, confirmation hashes, original unsubscribe tokens and exact KV expiry dates. Historical confirmation times were not invented. The migration ledger is marked complete.
- Removed only the **8 verified legacy subscription keys**. A fresh KV inventory found **0 subscription records**. Rate limits and anonymous metrics were retained.
- 61 unit tests passed; the guarded cleanup regression also passed after its addition. Lint passed with one existing unrelated CV hook warning. Next/OpenNext production build and TypeScript completed successfully.
- The 360px native form flow passed without JavaScript using the actual Supabase gateway and mocked email delivery. A separate production check on `3ctrix.com` confirmed that GET does not activate a subscription, POST confirmation persists to Supabase, and POST unsubscribe deletes it. Synthetic `example.invalid` test records were removed. No real emails were sent.
- Security, performance and health checks completed with no warning or critical issues. Policy-free private RLS tables produce intentional informational notices; newly created indexes may initially be reported unused.

This change does not activate billing or cancel any other organisation's existing subscription. Newsletter campaign drafts remain prepared for owner review and are not scheduled or sent.

## Community event ratings

`20261210150037_event_community_ratings.sql` adds the private `trix_event_ratings` table, a service-only `security_invoker` aggregate view, and two explicitly granted `security invoker` RPCs for atomic save/update and daily retention. The file was created with Supabase CLI 3.6.0 in an isolated container, then tested against PostgreSQL 17 before applying it to Atlas. The gateway additionally allows only these named rating resources. Subscription data/permissions are separate and unchanged.

The public `/api/events/ratings` route exposes aggregate scores/counts, or a browser's own scores when its signed cookie is valid. Writes validate a real catalogue ID, an already-attended year, self-reported attendance and at least three integer 0–10 criteria. The server derives the local series key and owner hash; callers cannot select an owner or edit event facts. Saving again atomically replaces the same browser/local-series review. Removal requires the matching signed cookie. No name, email or free-text review is collected.

`EVENT_RATINGS_SECRET` is an independent random server-only secret (32+ characters) in Cloudflare. Do not reuse the newsletter gateway credential for signing. The essential first-party cookie is HttpOnly, SameSite=Lax, Secure with a `__Host-` prefix in production, and lasts up to 12 months. A protected request-limit key lasts 24 hours; no raw IP is stored. The limit discourages bulk requests, but is not proof of identity. Clearing cookies or changing browsers can permit another review: these are self-reported community experiences, not verified attendees.

Annual editions with the same normalized name and city/country share ratings. Different cities retain separate experience. A rebrand/name/location change needs an explicit subject-key migration if feedback should follow it. Social-series audience deduplication remains independent. The attended year range is always shown beside community scores so past experience is not presented as a review of a future edition. The daily Worker cron removes reviews outside the current/prior-three-year edition window or last updated more than three years ago.

Criteria weights (sum 100): venue 10, speakers 20, networking 20, exhibitors 10, programme 15, organisation 15, value 10. Missing criteria are skipped, not zeroes. For each review, completeness is answered criterion weight / 100 and recency is `1 / (1 + 0.5 × years ago)`. Their product contributes to effective count `n`. The public community mean weights scores by criterion weight and recency. The index smooths it with five 6/10 prior reviews, then blends it with the original reach index using community share `0.6 × n / (n + 20)`. No reviews means no change to the original numeric index. The same calculation feeds the directory, event pages and category/city/month collections; sorting still puts dated events before undated ones. Raw social follower counts stay private.

Checks:

```bash
node --experimental-strip-types --test tests/*.test.mjs
NODE_USE_ENV_PROXY=1 EVENTS_TEST_URL=http://127.0.0.1:8788 node --env-file=/path/to/private-server.env --experimental-strip-types tests/eventRatings.browser.mjs
```

The browser suite uses the real private Supabase gateway with a unique synthetic subject that is absent from the public catalogue. It checks 360px and desktop controls, signed-cookie ownership, persistence across reloads, zero scores, updates without extra votes, isolation between browsers, index changes and removal. Its `finally` block removes that exact synthetic subject. No real user's rating is changed and no email is sent. `tests/eventRatings.schema.sql` runs only in an isolated test database and rolls back its fixture.

Community-rating release verified on 10 December 2026: Cloudflare Worker `429078bb-c342-4918-be52-158075b4f42d` serves 100% of traffic. Production event pages and aggregate/personal rating reads returned 200; incomplete ratings returned 422 and cross-origin writes returned 403. Reading does not set a browser cookie. Synthetic rating fixtures were removed (0 saved reviews at release); the 2 newsletter subscriptions remain present. No fabricated reviews or test emails were published. The existing routes and daily cron remain active.

## Current account-based release (supersedes anonymous ratings)

`20261210162609_member_accounts_ratings_and_plans.sql` adds private `trix_member_profiles`, account-owned ratings and private `trix_event_plans`. Every rating/plan owner references a profile, whose ID references Supabase Auth. All exposed tables have RLS enabled, browser grants revoked, and service-only invoker RPCs. The Worker derives owners from Supabase Auth’s `/user` verification, never from client `user_id` or metadata. First name/surname/email are private; phone/country are optional. Passwords exist only as Supabase Auth-managed hashes. Legacy anonymous rows/columns are preserved, but excluded from member summaries; new reviews do not collect an attended year.

The private gateway now has a narrow account-action allowlist for registration, verification, password login, refresh, user lookup, profile changes, password recovery/update and logout. Supabase Auth generates one-time links for the existing Resend transport. The GET email landing page only displays a confirmation form; an explicit same-origin POST exchanges the token and sets HttpOnly/SameSite=Lax/Secure cookies in production. Access cookies last up to an hour, refresh cookies up to 30 days. Tokens/passwords are never returned to JavaScript or stored in browser localStorage. No Supabase project-wide credential leaves the Supabase function runtime.

The eighth criterion is `learning` (Takeaways). Weights now sum to 100: venue 10, speakers 15, networking 20, exhibitors 10, programme 15, organisation 10, value 10, learning 10. The member aggregate view uses completeness × `1 / (1 + 0.5 × years since updated_at)` for confidence. Bayesian smoothing and the maximum 60% community blend remain unchanged. The daily task deletes reviews older than three years. One account/local-series review is enforced by a unique database constraint; changing devices does not add another vote. Confirmed email is required, while actual attendance remains self-reported.

Plan updates are atomic through `trix_edit_event_plan`. Its `publish` action copies private IDs into `shared_event_ids` and creates/reuses an unguessable share token; `revoke` clears both token and snapshot. Public share responses project only the selected catalogue facts and never expose profile data or owner IDs. Snapshot reads are not cached so revoked links stop working on the next request. Membership does not imply newsletter consent.

Integration checks use no real recipients:

```bash
node --experimental-strip-types --test tests/*.test.mjs
NODE_USE_ENV_PROXY=1 EVENTS_TEST_URL=http://127.0.0.1:8788 node --env-file=/path/to/private-server.env --experimental-strip-types tests/memberAccounts.browser.mjs
```

The browser suite uses a local HTTP bridge for the real account/rating/plan handlers and mocks only Resend. It verifies native confirmation, real password login/recovery, profile persistence, cross-device ownership, eight criteria without year, 360px/desktop layout, private plans and revocation. Synthetic rating subjects are absent from the real catalogue. It signs test sessions out and writes `/tmp/3ctrix-members-browser-cleanup.sql` containing only exact synthetic-email cleanup predicates; execute that query through the authorised project connection after the run. Never replace the mocked mail transport with real recipients. Account/profile deletion cascades test ratings/plans.

First-party site analytics is now available in the private owner dashboard, as documented below. No provider SDK, email export or account-identification analytics is active.

## Pending Auth users and profile creation

Supabase Auth normally keeps an unconfirmed registration separately from verified
users. It cannot sign in, rate events or save plans. Gateway version 5 now waits
for email confirmation before creating a new member profile, preserving the
requested name and optional contact details in pending Auth metadata until then.
Existing pending profiles remain as stored previously; no account or profile was
deleted. The owner stopped further changes after locating Supabase's verified
status. No retention job or schema migration was applied, and the website release
was not changed. `tests/accountVerification.test.mjs` covers this gateway change.

Supabase advisors completed security/performance/health checks. One provider warning remains: [leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) is disabled because Supabase offers that optional check only on Pro and above. This release enforces a 10-character minimum, rate-limits account operations, requires email confirmation and uses Supabase Auth-managed password hashing. It does not activate a paid plan.

Member release verification — 10 December 2026: Worker `31cb24ad-6f31-4adb-b4d9-832f403c848e` is active at 100%; gateway version 4 blocks the old anonymous save RPC. Live account/rating reads and account/plan pages returned 200; anonymous voting and private plan reads returned 401. A synthetic confirmed account then verified production password login, private profile persistence, Secure/HttpOnly/SameSite cookies, private plan access, input validation and sign-out. No test emails or public reviews were submitted. All synthetic Auth users/profiles/ratings/plans were removed (0 remaining test accounts, 0 ratings, 0 plans); the 2 newsletter subscriptions remain present. The 68 unit tests, real-Supabase browser flow, PostgreSQL fixture, native newsletter regression, lint and final production build completed successfully. The sole provider warning is the optional Pro-only breached-password check noted above.


## Live catalogue and owner management

Canonical events now live in `trix_events` with structured name, permanent slug,
dates, city/country, topics, website and publication status. Its `data` column
preserves the remaining public fields. `trix_event_internal` keeps private social
inputs and verification details; `trix_event_catalogue_sources` holds nine complete
source snapshots. A one-shot `trix_event_catalogue_imports` ledger records the
verified migration; it cannot replay over later edits. The catalogue state records
real database changes, while imported per-event modification dates were preserved.

Only the already-confirmed `beatrizferreira2176@gmail.com` account is in
`trix_event_admins`. Its `/events/account` page links to `/events/manage`. All writes
require both a verified Supabase session and that explicit allowlist. It is not
inferred from a name, signup order or user metadata. All exposed tables retain
RLS with browser grants revoked; named write/read RPCs are service-only security
invokers. Permanent slugs cannot change; optimistic revisions prevent overwriting
another edit, and imports create drafts with duplicate checks.

Production uses `EVENTS_CATALOGUE_STORAGE=supabase`. Catalogue lookups have a
15-second memory cache; new requests, SEO routes, share images and sitemap read
the database without reimporting the build backup or redeploying. The owner can
also use Supabase's Table Editor; use the dedicated management form for automatic
location matching, validation and import. Archive rather than deleting events so
historical metadata remains available privately. Private reach inputs remain in
Atlas and raw follower counts never enter public responses.

## Private site analytics (11 December 2026)

`20261211120624_private_site_analytics.sql` adds the private RLS-enabled
`trix_site_analytics` table and service-only collection, report and retention RPCs.
Browser roles have neither table nor function access. The report additionally
checks `trix_event_admins`; its caller ID is derived from a confirmed Supabase Auth
user by the existing authenticated gateway, never accepted from the browser.
The gateway's `analytics/collect`, `analytics/report` and `analytics/prune` paths
reuse its server authentication without exposing a project-wide key. The deployed
function remains compatible with the existing catalogue/accounts/subscriptions.

Only daily visitor HMACs, action IDs, sanitised paths/actions, bounded details,
referrer domains, device categories and country codes are stored. No account IDs,
contact details, raw IP addresses or user-agent strings enter this table. The
Worker's separate `SITE_ANALYTICS_SECRET` is held only in server configuration.
The daily cron calls the retention RPC to delete records older than 90 days.
Reports contain aggregates only, with daily visitor estimates summed per range.
The owner dashboard is `/events/analytics`. No third-party SDK, browser storage,
email export or account-identification analytics is involved.
