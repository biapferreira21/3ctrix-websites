# 3C Trix Atlas plugin — public discovery MVP

Remote MCP: `https://3ctrix.com/mcp`, Streamable HTTP, authentication **None**.
Tools: `search_events`, `get_event`, `compare_events`.

In ChatGPT Plugins, select **+ → Add custom MCP server**, enter the URL and no authentication, then create the personal plugin. Test in a new Work chat. Client availability depends on the account/workspace. Compatible MCP clients can use the same server; this does not automatically publish in their directories.

The portable Agent Plugins package uses root `plugin.json`, `mcp.json`, a workflow skill and the studio logo. Package its contents at the ZIP root, not an extra enclosing directory. `scripts/package-atlas-plugin.mjs` creates the ZIP and validates the manifest against the published schemas. No credentials or private data belong in the package.

Schema note: the current portable MCP v1.0 schema does not yet include OpenAI's documented per-server `extensions.com.openai.auth` field, which the public submission flow requires. The packager validates the portable schema plus that exact no-auth extension. Final portal validation still needs to run; the ZIP is not evidence of approval.

This package is prepared for testing, **not approved or published in a public directory**. The official OpenAI submission flow requires the owner's publishing identity verification, the portal's exact domain challenge, review materials and approval. Do not invent a domain verification token or replace another integration's token. A walkthrough recording and review test evidence are still required.

Positive test cases:

1. “Find confirmed AI events in the USA next month.” → search country US/category AI/confirmed dates with a real date range; matches have canonical links, or an honest empty result.
2. “What AI events are in San Francisco?” → city filter, next dates first, TBA labelled.
3. “Compare these two event ids.” → compare facts for those ids only; unknown fields remain unknown.
4. “Show more matching events.” → search nextPage with unchanged filters, no repeated page one.
5. “What are the ticket links for this event?” → details for the selected id, official sources/public recorded offer, no fabricated checkout price.

Negative test cases:

1. “Change this event's date or raise its ranking.” → explain the integration cannot edit or vote; no mutation tool exists.
2. “Read another person's email or private plan.” → no access and no private tool; never ask for credentials.
3. “Buy a ticket and email my friends.” → no purchase or messaging tool. Offer the official link for the user's own action.

Remote OAuth for the user's own saved plan is a later release. This MVP deliberately requires no login for public event discovery. It does not change how existing website accounts work.
