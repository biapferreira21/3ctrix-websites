# Atlas distribution roadmap

12 December 2026. Target: AI event discovery in the US and EU. Promotion budget: zero. Ora goal: 75/100 in the future; active use and return visits remain the product measures. A protocol change does not guarantee a particular Ora score or platform recommendation.

## First: Google and useful content

Setup completed on 12 December: the HTTPS property was verified, Google processed the sitemap with 3,408 discovered URLs, and the US/Europe/San Francisco AI landing pages were accepted into the priority crawl queue. Search generative AI is inherited as Include. These results confirm setup and discovery, not indexing or traffic growth; the new property's performance reports still need time to populate.

- Verify Search Console access, submit the existing sitemap and inspect real indexing/queries before adding more landing pages.
- Check **Settings → Search generative AI**. Google's current control includes AI Overviews, AI Mode and generative Discover features. Inclusion is the default, but the property's actual inherited setting must be checked. No setting has been changed in this account.
- Improve the AI US/Europe pages from actual queries. Keep exact dates, venues, official links and freshness useful. Validate Event rich-result eligibility for individual confirmed editions; valid markup is not guaranteed rich-result placement.
- Publish original, specific comparisons and first-hand recommendations, with byline and real source dates. Examples: a US AI developer-event shortlist; EU AI events by technical focus and travel requirements; a guide to choosing a useful networking event. Select actual editions and verify facts before publication. Avoid a mass of nearly identical generated keyword pages.
- For Discover, use timely original stories and representative images at least 1200 px wide, with large previews permitted. Discover is supplemental and unpredictable; a logo grid or directory alone is not a dependable acquisition plan.
- Use existing ambassador relationships to earn relevant resource links. Prepare the material; do not contact partners, post publicly or send newsletter campaigns without an explicit request.

## Next: one MCP service, multiple compatible clients

The first hosted release exposes public search, details and comparison through `/mcp`. It shares the live website catalogue, uses the official MCP TypeScript SDK and accepts no account credentials. There is no separate AI model or per-query model API in this implementation.

The plugin package under `plugins/3ctrix-atlas` is ready for local/personal testing. Public release requires OpenAI owner identity/domain verification, automated checks, review cases and a walkthrough recording. Other MCP-compatible assistants can connect to the endpoint, but each client's discovery and directory rules are separate. A plugin listing does not ensure the website will be cited in ordinary unconnected ChatGPT search answers.

Measure plugin use separately from website page views. A useful answer inside ChatGPT may not produce a site visit; track successful tool use and downstream canonical-link visits rather than treating every tool call as a website user.

Later, add standards-based OAuth for private saved plans, with minimal scopes and the same confirmed identity/profile rules as the website. Do not expose email lists, private plans or editing through the public MCP tools. Reusing the website password/session directly in an external tool is not remote OAuth.

## Mobile: installable web app before a native build

The installable web app now has a branded manifest and icons, standalone launch into `/events`, and map, calendar and plan shortcuts. The small install control appears in the footer when the browser offers installation; iOS gets manual home-screen instructions. No event or private response is cached by the worker. Offline navigation shows a generic reconnect screen. This is a PWA, not a Google Play or native Android package.

An Android app becomes worth evaluating when returning users want specific device features such as opt-in reminders or offline access to their own itinerary. Consider a Trusted Web Activity or native shell only after that need is demonstrated. A Play Store listing alone does not establish a user acquisition channel.

Use the existing Play Console account if available. A new developer account currently has a US$25 one-time fee. New personal accounts created after 13 November 2023 have a closed-test requirement of at least 12 continuously opted-in testers for 14 days before applying for production access. Account-specific requirements still need to be checked. No account purchase, app submission or advertising spend has been made.

## Official references checked

- OpenAI plugins overview: https://developers.openai.com/plugins
- MCP personal plugin quickstart: https://developers.openai.com/plugins/quickstart
- Public submission: https://developers.openai.com/plugins/deploy/submission
- Google AI visibility guidance: https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- Search generative AI control: https://support.google.com/webmasters/answer/16908024
- Event structured data: https://developers.google.com/search/docs/appearance/structured-data/event
- Discover guidance: https://developers.google.com/search/docs/appearance/google-discover
- PWA installation: https://web.dev/learn/pwa/installation/
- Play registration: https://support.google.com/googleplay/android-developer/answer/6112435
- New personal-account testing: https://support.google.com/googleplay/android-developer/answer/14151465
