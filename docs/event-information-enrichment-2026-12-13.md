# Event information enrichment — 13 December 2026

275 existing event records were enriched or corrected in the canonical Supabase catalogue. All 2,844 records, IDs and permanent event slugs were retained. No catalogue reimport or new external editing permissions were introduced.

## Research coverage

The initial batch selected 650 upcoming or undated records, prioritising the owner's picks and AI events in Europe and the United States. It inspected 646 unique supplied event URLs, then followed relevant official programme, speaker, venue and registration links. Across the complete task, 787 unique URLs were attempted: 739 returned readable HTML, 36 were excluded or had unavailable robots instructions, and 12 were unavailable. Source failures were not interpreted as cancellations.

This is bounded source research, not independent verification of every claim in the complete catalogue. A successful response or an Event schema was not sufficient to publish a fact: current-edition identity, visible dates, locality, ticket eligibility and historical content were checked. Conflicting structured metadata was not automatically promoted.

## Added information

| Public field coverage | Before | After | Net increase |
| --- | ---: | ---: | ---: |
| Venue name | 444 | 489 | 45 |
| Venue address | 338 | 362 | 24 |
| Tickets / registration link | 549 | 648 | 99 |
| Programme / agenda link | 680 | 722 | 42 |
| Speaker page link | 508 | 540 | 32 |
| Recorded ticket price | 15 | 38 | 23 |

198 generic event descriptions were replaced with more informative English descriptions of topics, intended participants and event format. Prices distinguish current tiers, online versus in-person participation, tax treatment when published, and expiry dates when available. University courses include relevant teaching format, credits and closed application deadlines when explicitly published.

Long named-speaker lists are now collapsed behind an accessible native disclosure, keeping the detail page compact without discarding the information. Publisher organisations and placeholder names were removed from speaker arrays. Roster names that could not be tied to the current edition were not presented as confirmed future speakers.

## Notable corrections and sources

- **HumanX:** corrected New York to Las Vegas; the current venue is Mandalay Bay. [Official US edition](https://www.humanx.co/us).
- **VAST Forward:** retained Salt Lake City and replaced the erroneous Los Angeles hotel/address with The Grand America and Little America Hotel. The visible event page contradicts its structured venue data. [Official edition](https://www.vastdata.com/vast-forward).
- **Après-Cyber:** corrected Bridgeport to Park City, Utah; venue and address match the Blair Education Center. [Official edition](https://aprescyber.com/).
- **SaaStr AI Annual:** corrected the host city to San Mateo, at San Mateo County Event Center. The site's domain contains 2026, but the current visible edition is 2027; historical agenda material was not promoted as a current roster. [Official page](https://www.saastrannual2026.com/).
- **Intelligence Disrupt:** recorded Irving as the actual venue city and corrected the venue address. [Official edition](https://intelligencedisrupt.com/).
- **Gartner Data & Analytics Summit:** added 8–10 March 2027, Gaylord Palms Resort & Convention Center in Kissimmee, in the Orlando area; replaced the previously unverified New York location. [Official edition](https://www.gartner.com/en/conferences/na/data-analytics-us).
- **Yotta:** added 20–22 September 2027 at The Venetian, Las Vegas. [Official edition](https://yotta-event.com/).
- **ContainerDays & AI Context Warsaw:** corrected the date to 10 June 2027. [Official edition](https://www.containerdays.io/containerdays-warsaw-2027/).
- **Agentic AI Austin:** corrected the date to 24 February, corroborated by the current agenda and registration pages. [Agenda](https://world.aiacceleratorinstitute.com/location/agenticaiaustin/agenda).
- **Agentic AI Chicago:** corrected the date to 13 May, corroborated by the current agenda and registration pages; previous speakers remain historical. [Agenda](https://world.aiacceleratorinstitute.com/location/agenticaichicago/agenda).
- **AI Product Summit Silicon Valley:** corrected the date to 14 April. [Official edition](https://world.productledalliance.com/location/ai).
- **AI for Customer Support Boston:** corrected the duration to the single day, 26 October. [Official edition](https://events.customersuccesscollective.com/location/aisupport).
- **AI Context New York:** removed the unsupported March date and rejected the December schema placeholder; the organiser explicitly says dates and venue TBC. [Official edition](https://www.containerdays.co/e/ai-context-new-york).
- **PASS Europe:** removed an invented exact November day; London and November 2027 are announced, exact dates are TBA. [Official edition](https://passdatacommunitysummit.com/europe/).
- **Agentic Web Summit Munich:** corrected a Berlin ticket URL and the wrong postal code; the current venue is Holiday Inn Munich–Unterhaching, Inselkammerstraße 7–9, 82008 Unterhaching. Unsupported hours were removed. [Current Munich edition](https://agentic-web-summit.de/muenchen/).

Nine event date ranges changed in total. Fourteen identical start/end timestamp pairs used as date placeholders were removed, together with one other unsupported start/end pair. Their underlying event dates were retained unless separately corrected from the visible official source.

## Price quality

Published structured minima sometimes described expired tiers. Current visible pricing and tier deadlines were used instead:

- **Pharma Meets AI:** €990 through 31 December 2026, rather than the stale €890 schema value. [Registration](https://www.pharmameetsai.com/register).
- **Pharma Omnichannel:** €1,090 December rate, rather than the closed €590 or €890 tiers. [Official pricing](https://www.pharmaomnichannelconference.com/).
- **QCon AI Boston:** $1,095 through 12 January 2027, rather than the expired $995 rate. [Official pricing and FAQ](https://boston.qcon.ai/).
- **Civo Navigate London:** £50 Super Early Bird through 14 December 2026; later tiers were not represented as current. [Official edition](https://www.civo.com/navigate/london/2027).
- **data:unplugged:** €712.81 including VAT for the Festival Pass, distinguished from the €599 net price, hotel bundles and group passes. [Official ticket information](https://www.data-unplugged.de/en).
- **Aalto winter school:** published €1,270 tuition and 3 ECTS, with the already-closed application period made explicit. [Official course](https://www.aalto.fi/en/aalto-university-summer-school/introduction-to-ai-and-machine-learning-winter-school).

No sales, availability or price-combination promises were inferred. Existing ambassador codes and commercial terms were preserved, and commissions remain private.

## Provenance and safeguards

The previous row, explicit patch, source URLs and editorial reasons for each changed record are retained privately in `trix_event_internal.source_metadata["enrichment-2026-12-13"]`. Public records contain factual fields and source links with their observation dates, not operational verification notes or full source dumps.

Updates used row-revision checks, per-field merges and a single transaction. Live read-back matched every changed public field after normalising root URL slashes. SQL checks confirmed 2,844 published records, zero changed event slugs, and zero changed pick/code/index/logo payloads. Accounts, subscriptions, ratings, plans and permissions were not modified.

After the update, date coverage is 2,024 confirmed, 165 provisional, 83 unverified and 572 TBA, totalling 2,844. Seventy-three past editions remain stored and are hidden by default. Many records still lack venues, prices or confirmed dates; the catalogue does not treat unknown fields as verified facts.

## Reusable editorial tools

```sh
python scripts/collect-event-evidence.py catalogue.json /tmp/event-evidence --limit 650
python scripts/extract-event-evidence.py catalogue.json /tmp/event-evidence/sources > candidates.json
node scripts/audit-event-data.mjs catalogue.json 2026-12-13
python tests/eventEvidence.test.py
```

The collector and extractor are read-only: they create evidence and review candidates, never database updates. Tests cover mismatched editions, conflicting cities, existing-field conflicts, zero-duration times, organisation performers, and expired or restricted offers. Final publication still requires review of current visible content; source metadata alone can be stale.

121 JavaScript tests and six Python evidence tests passed. TypeScript validation and the OpenNext production build passed. Ten live browser checks passed at 360 px and 1280 px across HumanX, Pharma Meets AI, QCon AI Boston, Digital Assets Forum and AI Context New York: factual text and JSON-LD matched the new values, the speaker disclosure opened and closed, and no horizontal overflow or browser JavaScript errors occurred. Cloudflare Worker version: `666332f7-8764-4bdd-bca0-5e232d617428`.
