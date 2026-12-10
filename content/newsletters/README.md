# Events newsletter: editorial drafts

Three English issues are prepared in `drafts.json`, with HTML and plain-text previews generated from the current public catalogue:

1. An introduction to the directory, map, filters, calendar and date alerts.
2. A 2027 planning shortlist: Building The Future, 4YFN and EthCC.
3. A crypto/fintech shortlist: EthCC and Money20/20 Europe.

Generate or refresh the previews from the repository root:

```bash
node scripts/preview-newsletters.mjs --output /tmp/3ctrix-newsletter-drafts
```

Open `index.html` to review all three. The generator rejects missing, expired, unreviewed or unconfirmed event records and expired editorial drafts. It does not independently recheck organiser sites: review official dates/links before sending. No attendee numbers, prices, endorsements or availability claims are invented.

These are **drafts, not scheduled or sent campaigns**. Preview generation reads no subscriber records and sends no email. The existing daily Worker task only handles requested date alerts; it does not send newsletter campaigns.

For an editorial send, use only active subscriptions with `eventId === "__newsletter"`. Pending confirmations and people who requested only an individual event's date alert must be excluded. Recheck subscription status at send time, deduplicate email addresses, and replace `{{unsubscribe_url}}` separately for each recipient with `https://3ctrix.com/api/events/alerts?action=unsubscribe&token=<their unsubscribe token>`. Never use the confirmation token or publish the subscriber list. Use the configured 3C Trix sender with the HTML and text versions, and keep an issue/recipient delivery record to prevent duplicate sends. The preview-only notice is for review and must be removed from a final email.

No automatic campaign sender has been enabled. A future request to send an issue must specify the approved issue and audience; preparing previews does not authorise emailing the list.

The event catalogue has no public mutation endpoint. Only 3C Trix maintainers can change it through the repository and deployment. Public correction, submission and organiser update controls have been removed.
