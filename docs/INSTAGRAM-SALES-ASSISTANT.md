# Instagram sales assistant

Use [Connect a store to Narrial AI](website-connection.md) for website discovery, AI configuration, merchant approval, refresh and post matching.

The catalog, inbox and automation screens use the existing Clerk workspace session. PostgreSQL stores the webhook receipt, conversation and queued inquiry in one transaction. The persistent Node API or standalone sales worker stores the decision and a unique reply action before calling Meta. An ambiguous send stays out of the retry queue for merchant review.

For DMs, the assistant uses up to six recent turns within 24 hours. It combines consecutive superseded text fragments from the last 30 seconds and checks numbered product choices against the last sent list and current catalog version. A new media reference starts a fresh product search. Complaints, missing policies and uncertain variant details go to Inbox for review. Published chat flows keep their configured choices, accepting replies such as “Details please!” and option numbers. See [runner settings](../DEPLOYMENT.md#sales-worker).

## HTTP API

Merchant routes are relative to `/api/workspaces/{workspaceId}/sales/`. Requests use the Clerk bearer token. Mutations use JSON. Responses use `{ data }` or the existing structured error envelope. Shared catalog and decision types live in `backend/packages/contracts/src/sales.ts`.

| Screen | Method and path | Request or response |
| --- | --- | --- |
| Home and Stats | `GET summary?range=24h\|7d\|30d\|all` | Provider-accepted private replies and DMs, new contacts, verified-link replies, tracked opens and click rate, time-saved estimate, attention state, retained AI usage and queue state |
| Catalog | `GET catalog?q=&offset=&archived=` | Up to 50 products with revision and verification time |
| Catalog | `POST catalog`, `POST catalog/{id}` | Catalog input plus `verified` and, for edits, the current `version` |
| Catalog | `POST catalog/import`, `POST catalog/{id}/archive` | An array of up to 50 product objects, or an empty archive request |
| Knowledge | `GET knowledge`, `POST knowledge` | Settings and policies. Writes accept `{ business, policies: { shipping, delivery, return, exchange, payment, faq } }`. Enter the FAQ question on its first line. |
| Mapping | `GET media`, `POST media/mapping` | Recent media from the connected account. Writes replace a mapping with `{ mediaId, productIds }`. |
| Inbox | `GET conversations?state=&offset=`, `GET conversations/{id}?offset=` | Conversation status, messages, drafts, product evidence and delivery outcomes |
| Inbox | `POST inquiries/{id}/review` | `{ action: "approve", text }` or `{ action: "reject" }`. A supported greeting may be added to a grounded draft. |
| Inbox | `POST conversations/{id}/control`, `POST conversations/{id}/delete` | `{ action: "pause" | "resume" | "resolve" }` or owner-only `{ confirmed: true }` for local deletion |
| Automation | `GET automation`, `POST automation` | Readiness and current state. Writes accept `{ enabled }`. |
| Automation | `POST preview` | `{ text, mediaId? }` returns a deterministic decision without dispatching a message. |
| Automations | `GET automations?range=7d` | Published and paused chat and comment rules with recorded hits, sends and clicks |
| Comment replies | `POST comment-automations/publish` | A `CommentAutomation` with a unique UUID `id` and `version` of zero for a new rule, or the saved version for edits |
| Comment replies | `GET comment-automations/{id}` | Saved rule, publication time and current edit version |
| Comment replies | `POST comment-automations/{id}/pause`, `POST comment-automations/{id}/resume` | Empty JSON object |

Published comment rules run independently of the catalog assistant switch. A new top-level comment can trigger one rule. A matching post-specific rule takes priority over a matching all-posts rule. Private replies are sent first when enabled. A public reply is queued only after Meta accepts the private reply, or immediately after matching for public-only rules subject to the configured delay. Repeated notifications are deduplicated. Pausing or republishing cancels queued work for the previous version. The inbox groups both deliveries under the original comment. See [deployment and tester setup](../DEPLOYMENT.md#enable-instagram-comment-replies).

Meta sends verification and notifications to `/api/webhooks/instagram`. The callback verifies the exact request bytes. Private replies address the comment ID and expire seven days after comment creation. DM responses address the messaging sender’s Instagram-scoped ID and expire 24 hours after the customer’s message. [Meta webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup) · [Meta private replies](https://developers.facebook.com/documentation/instagram-platform/private-replies)

Dashboard definitions are deliberately narrow: successful replies are `SENT`
reply actions accepted by Meta; new contacts use the first stored qualifying
interaction; and "replies with verified links" counts sent text containing a
server-validated catalog URL. Estimated time saved is two minutes per automated
private reply to a comment plus three minutes per automated direct message
accepted by Meta. Queue counts come from persisted reply-action and
review states and refresh every 30 seconds while the dashboard is visible.

Comment-to-DM automations send the website's HTTPS address directly. Publishing adds `https://` to bare website addresses and upgrades `http://` links. These direct links do not contribute to tracked opens or click rate.

Sent catalog links use `/api/sales-links/{id}` on the callback origin. The public endpoint resolves an opaque ID to the verified destination stored for the message and records eligible GET requests before redirecting. HEAD, known crawler user agents, and identified prefetch requests are excluded. A message counts once toward click rate even if multiple links in it were opened. Click rate uses accepted tracked messages sent within the selected range and counts which of those messages were opened in that range. Opens are observations of redirect requests and do not measure purchases.

## Meta integration boundary

Reviewed against Meta's official documentation on 2026-12-26. This repository's
existing Unified Login route remains in place and is pinned to Graph API v27.0.
Its configuration requests only `instagram_basic`,
`instagram_manage_comments`, and `instagram_manage_messages`. Narrial does not
request content-publishing or advertising access. Meta webhook delivery still
requires the app/account subscriptions, relevant permission access level, an
HTTPS callback, and App Review/live-mode conditions outside this repository.
Rate-limit responses are handled as bounded retryable failures; current Meta
limits remain provider-controlled and must not be treated as a quota guarantee.

Official references: [Instagram comment requirements](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-comment/),
[Instagram webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram/),
[Graph API rate limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/),
and the [Instagram Platform changelog](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/).

## Catalog import

Paste an array of merchant-supplied product records. Imports are validated in one transaction. The price is a numeric amount in the supplied currency. Variants inherit the product URL and price when the variant fields are null. Stock is explicit for each variant. Reverify manually sourced catalog facts after seven days or when they change.

```json
[
  {
    "sku": "REEF-1",
    "name": "Reef sandal",
    "category": "footwear",
    "description": "Summer sandal",
    "currency": "INR",
    "price": 1250,
    "availability": "in_stock",
    "url": "https://shop.example.com/products/reef",
    "source": "Merchant inventory",
    "verified": false,
    "images": [],
    "attributes": { "style": "casual" },
    "variants": [
      { "sku": "REEF-BLACK-8", "size": "8", "color": "black", "shade": "", "price": null, "availability": "in_stock", "url": null }
    ]
  }
]
```

## Authorized tester checklist

1. Obtain live-test approval. Use an isolated Instagram professional account with one authorized tester sending the inquiry. Confirm the existing Unified Login app has the appropriate test access, permissions and `comments` and `messages` account subscriptions to the callback. Missing Meta settings require separate approval. [Unified Login setup](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)
2. Apply the Drizzle migrations in the approved test database with `npm run db:migrate`. Build with `npm run build:backend`. Run `npm run start:sales-worker` as a persistent process with the API runtime environment and the same PostgreSQL database. The API image includes the compiled worker.
3. Set `NARRIAL_SALES_SEND_ACCOUNTS` to the approved test professional account ID on both services. Leave workspace automation off and **Review each reply before sending** selected. The test works without a model key. Optional model use requires `OPENAI_API_KEY` and `NARRIAL_SALES_OPENAI_MODEL` on the worker.
4. Connect Instagram through existing onboarding. Add a verified product with ₹1,250, stock, a black variant and the exact HTTPS purchase URL. Map the test Reel to it. Preview “Price?” with the Reel ID.
5. Have the tester comment “Price?” on the test Reel. Inspect and approve the draft in Narrial’s Inbox. On the tester’s Instagram, confirm exactly one private reply appeared in the inbox or message requests. Open the link and confirm the product page.
6. Have the same tester reply “What about black?” in the DM. Within 24 hours, inspect and approve the follow-up. Confirm it refers to the original product and black variant, reaches the same tester and appears as sent in Narrial. Confirm Home records both replies.
7. Take over the conversation and confirm any later inquiry stays in review. For an **Unknown** delivery, compare the Instagram thread against the attempt in Narrial. Remove the test account from the sending list when the test is complete.

The model selects among server-rendered, grounded responses. Merchant tone and preferences guide selection. The first release supports recent account media and organic text conversations. Dashboard usage shows persisted call and token counts.
