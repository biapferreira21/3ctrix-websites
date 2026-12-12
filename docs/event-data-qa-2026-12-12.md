# Event data QA — 12 December 2026

198 existing event records were corrected in the live Supabase catalogue. All 2,844 IDs and permanent event links were retained. No catalogue reimport was used. The previous row, patch, source URLs and reasons are retained privately in `trix_event_internal.source_metadata["qa-2026-12-12"]` for those records.

## Scope and results

The structural audit covered every public record. Current official pages were examined for priority picks, upcoming AI events, invalid US city fields and missing official links. 23 dated editions received a fresh verification date. Translation and website-only fixes did **not** make an edition newly verified.

| Check | Before | After |
| --- | ---: | ---: |
| Total records | 2,844 | 2,844 |
| Upcoming or undated records | 2,804 | 2,804 |
| Past editions retained, hidden by default | 40 | 40 |
| Missing official website | 14 | 0 |
| US state abbreviations in the city field | 16 | 0 |
| City names using the aliases corrected in this review | 38 | 0 |
| Records with a venue | 428 | 444 |
| Records with ticket / registration links | 542 | 549 |
| Records with a recorded price | 11 | 15 |
| Confirmed dates | 2,015 | 2,021 |
| Provisional dates | 170 | 168 |
| Unverified dates | 83 | 83 |
| Dates TBA | 576 | 572 |

Date groups cover the complete catalogue, including retained past editions, and sum to 2,844. The audit found no invalid date ranges, duplicate IDs/slugs, exact name/city/date duplicates, invalid city coordinates or malformed stored prices. This is a structural result, not a claim that every event has been independently reverified or every possible series duplicate resolved.

116 imported descriptions had catalogue boilerplate replaced by concise English descriptions faithful to their original topics. Across all corrections, 178 descriptions, 58 city fields and six event names changed. Exact repeated names were removed from six speaker lists. Historical speaker lists were not copied into future editions.

## Material factual corrections

| Event | Correction | Official source |
| --- | --- | --- |
| IEEE BigData 2026 | Phoenix, not Yuma; Sheraton Phoenix Downtown, 340 N 3rd St | [Event](https://bigdataieee.org/BigData2026/) · [Venue](https://bigdataieee.org/BigData2026/attending/venue/) |
| HPDC 2027 | Full event ends 10 June; main conference 7–9 June, workshops 10 June; Atlanta | [HPDC](https://hpdc.sci.utah.edu/2027/) |
| Rise of AI | Logenhaus, Berlin; hybrid format; €899 in-person Singularity Early Bird, plus VAT/payment fees, until 31 December 2026; free livestream distinguished from in-person admission | [2027 edition](https://riseof.ai/conference-2027/) |
| Lisbon AI Summit 2027 | Lisbon Congress Centre, individual ticket link, €780 conference pass excluding VAT and the published 2027 speakers | [Official site](https://lisbonaisummit.com/) |
| Proof of Talk Paris | Edition-specific page; Musée des Arts Décoratifs, Louvre Palace; admission by application; no unannounced 2027 speakers inferred from the 2026 roster | [Paris edition](https://proofoftalk.io/paris/) |
| WACV 2027 | Lake Buena Vista / Disney Springs; workshops 4–5 January, main conference 6–8 January; registration link | [WACV](https://wacv.thecvf.com/) |
| ISE | Correct Gran Via venue address, main opening/closing times and four-day ticket offer; early-access hours distinguished | [Location and hours](https://www.iseurope.org/location-opening-hours) |
| European Chatbot & Agentic AI Summit | Current name, hybrid format, Edinburgh venue/address and in-person pass; 16 March networking distinguished from the 17–18 March conference | [Official site](https://theeuropeanchatbot.com/) |
| NLDL 2027 | Confirmed 12–14 January main conference; wider 11–15 January winter-school programme distinguished | [Official site](https://www.nldl.org/home) |
| DevFest Ahlen 2026 | Published local 16:00–21:00 time, venue and registration link | [Dated GDG event](https://gdg.community.dev/events/details/google-gdg-ahlen-presents-devfest-ahlen-2026-the-ai-agentic-era/) |

Verified US host cities were restored for FAST (Renton), NSDI (Providence), INFOCOM (Honolulu), HPDC (Atlanta), SAIS (Santa Clara), CVPR (Seattle), ICAPS (Columbia, South Carolina), OSDI (Baltimore), CHASE (Chapel Hill) and USENIX Security (Denver). City-centre coordinates use the GeoNames city reference with the stated US state; they are not represented as venue coordinates.

Four unique previously undated entries now have official 2027 dates:

- [ISSCC](https://www.isscc.org/): 14–18 February, San Francisco.
- [Product at Heart Leadership](https://productatheart.com/leadership): 12–13 April, Hamburg. Historical venue material was not promoted as a confirmed 2027 venue.
- [re:publica Berlin](https://re-publica.com/en): 10–12 May, STATION Berlin.
- [Productized Conference](https://productized.co/conference): 27–28 October, Lisbon; venue and ticket sales still TBA.

## Preserved and unresolved

- Picks, codes, index values, logos, event IDs and event slugs were compared with the private before-state and did not change. Existing ratings, plans, profiles, subscriptions and owner permissions were preserved.
- English city spelling changes preserved their original coordinates. Old city collection links redirect to their canonical English counterpart; event links remain unchanged.
- ICLR's official page confirms California but does not publish a city. SenSys, SPAA, SIGMOD and IMC could not be independently retrieved under the source-access rules used in this review. Their invalid state-code city labels became TBA; their original values are preserved privately. No city or new verification date was invented.
- WACV has a verified city name, but no independently verified city-coordinate pair was added; its pin remains explicitly country-level. Sicily was not guessed into a specific city for SLT.
- Matching dated and generic series entries were retained rather than merged speculatively. Past 2026 pages for Product Festival and BSides Lisbon were used to restore official links, not fabricate 2027 dates.
- 572 entries still have dates TBA, and many still lack prices or venues. These require additional official-source research. Source access failures are not evidence that an event is cancelled or its website broken.

## Repeatable checks

Save the current public `/api/events/catalogue` response, then run:

```sh
node scripts/audit-event-data.mjs catalogue.json 2026-12-12
```

The command is read-only and exits nonzero for structural errors. Warnings cover untranslated copy, known city aliases, state-as-city values, missing links, repeated speakers, expired offers and possible exact duplicates. Unknown facts remain review work; the audit does not infer replacements. Recorded offers remain stored, but expired prices are no longer displayed as current in event details or comparisons.

Live data was read back after writing and matched every patched public field. Private SQL checks confirmed zero changed event slugs, zero changed pick/code/index/logo payloads and zero lost coordinates from city translations.

Release verification:

- 120 automated tests passed; TypeScript check and OpenNext production build passed.
- Eight live browser checks passed: Lisbon AI Summit, BigData, ISE and Rise of AI at 360 px and 1280 px. Each page displayed the expected new facts and event JSON-LD, with no horizontal overflow or browser JavaScript errors.
- Seven old city collection URLs returned HTTP 308 to the canonical English city, including preservation of query parameters. Canonical city pages and the live sitemap returned HTTP 200; the sitemap includes real 12 December content modifications.
- Published Cloudflare Worker version: `50059d98-fac0-4480-9f1f-b73dcd58cd1e`.
