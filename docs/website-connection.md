# Connect a store to Narrial AI

## Merchant workflow

1. On **Home**, enter the store's canonical public HTTPS address and select **Connect website**. The owner confirms permission to read the site and analyze its public content. Use the direct destination if the domain redirects.
2. Follow **Check access**, **Read the store**, **Check details** and **Save for review**. Reloading Home reads the latest database state. The page count measures successful reads. Fast steps can finish between updates.
3. Compare each finding with its source. Uncheck incorrect or incomplete products and policies. Check any suggested Instagram matches that refer to the exact product. Then select **Approve for replies**. Until approval, the previous approved facts remain in effect until they expire.
4. Select **Test replies & map posts**. Map any remaining posts or Reels, review the language and reply settings, and preview questions such as “Price?” using the media ID. A preview never sends a message. The owner can start or pause the catalog assistant when the existing Instagram readiness requirements are met. **Review each reply before sending** defaults to on. Published comment rules and chat flows retain their own behavior.
5. Select **Scan again** and approve after changes. Product observations expire after 24 hours, and website policy and business facts expire after seven days. The clock starts at the scan. There is no background inventory synchronization. Approval replaces all website-managed products and policies, including removal of omitted items. Check partial-scan warnings carefully.
6. **Disconnect website** archives website products and knowledge, removes their media links and drops the saved scan. Manual knowledge and feed records remain. Existing audit and conversation history remain subject to the service's normal retention rules.

## Runtime and provider setup

Run `npm run db:migrate` once with the release database configured, including migration `0009_website_connections`. Deploy the API, sales worker and web app together. Follow [Instagram deployment](../DEPLOYMENT.md) for Clerk, Meta, webhooks, sending accounts and the worker. Allow time for the synchronous request to finish, including 20 seconds for crawling, 15 seconds for the model, and Instagram and database overhead. The scan holds no transaction during remote calls. An interrupted scan is retryable after two minutes.

Set only server-side environment variables on the API and sales worker. The API runs page analysis. The existing sales pipeline uses the same provider for harder customer questions.

| Provider | Settings |
| --- | --- |
| OpenAI Responses | `OPENAI_API_KEY` and `NARRIAL_SALES_OPENAI_MODEL` |
| Compatible Chat Completions | Full HTTPS endpoint in `NARRIAL_LLM_CHAT_URL`, separate `NARRIAL_LLM_API_KEY`, and `NARRIAL_LLM_MODEL`. The endpoint must support bearer authentication and strict JSON schema responses. This configuration takes precedence. |
| No provider | The parser, merchant approval, verified replies and manual media mapping work without model calls. |

Each scan can issue one paid model request. It sends public page URLs, bounded text extracts and product names. Raw HTML, Instagram credentials, account captions and customer conversations are excluded from the extraction request. The separate customer assistant can send the customer question, recent context, merchant settings and grounded reply choices. Keep these keys out of browser variables. Review the provider's data handling before enabling it.

## Source coverage and safeguards

The reader checks robots rules and pins public IPv4 addresses for HTTPS requests. It reads up to 20 same-origin HTML pages including the submitted page, home page, product links, collections and policy links. It skips redirects, credentialed or parameterized discovery URLs, unsupported content, and pages over 1 MB. It does not execute JavaScript or log in. Large, blocked and client-rendered catalogs may require a [merchant feed](merchant-catalog-feed.md).

The parser reads JSON-LD products, product groups, offers, selected Open Graph and microdata fields, and explicit text prices on product pages. It retains up to 50 products, eight image URLs and forty variants per product. It leaves ambiguous prices or stock unknown. The [extraction prompt](../backend/api/src/sales/website-learning.ts) asks for exact passages in the source language. The server checks evidence and accepts only observed data. An unavailable model falls back to page parsing. The review supports one passage per topic. Check that any exceptions, rates and locations are complete. Image URLs support visual review. Suggestions use captions, product names, SKUs and links from up to 25 recent Instagram posts, without image or video recognition.

Approval writes versioned catalog rows and knowledge facts in a workspace-scoped transaction. Stable product URLs preserve product IDs and mappings across refreshes. The reply engine checks approved facts and their freshness again before dispatch. Unsupported questions, ambiguous matches and stale information can trigger clarification or review. Avoid importing the same product from multiple sources.

## API contract

Use the workspace bearer token under `/api/workspaces/{workspaceId}/sales/`. Read access requires `KNOWLEDGE_READ`. Only owners with `KNOWLEDGE_MANAGE` can change the connection. The response data follows [WebsiteConnection](../backend/packages/contracts/src/sales.ts).

| Route | Purpose |
| --- | --- |
| GET website | Returns the latest status, review evidence and approval counts, or null. |
| POST website/connect | Send `url`, `authorized: true` and the current `scanId` when rescanning. Inspect `stage` for review or failure. Only one website per workspace is supported. |
| POST website/approve | Send `scanId`, `skus`, `kinds` and `mediaIds`. These arrays select server-side findings. |
| POST website/disconnect | Send the current `scanId`. Success returns null. |

Scans share a 30-second rate limit with website previews and feed imports. On a timeout, read the latest status before retrying a mutation. A new scan invalidates the previous review ID. A failed scan never publishes partial results.
