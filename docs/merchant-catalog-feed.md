# Merchant catalog feed and safe reply testing

The Catalog & knowledge page (AI Agents) supports two separate data sources.

- **Import products from your website** discovers public structured product facts. The merchant must verify those facts. A repeated preview identifies previously imported SKUs.
- **Sync a merchant product feed** accepts an HTTPS JSON endpoint that the merchant controls and explicitly authorizes. This is a manual refresh of a complete feed, not a scheduled synchronization or an authorized Shopify/WooCommerce API connector.

## Feed contract

The URL must serve application/json directly over public HTTPS, permit the crawler, and require no query token or admin credential. Product and variant purchase links must be on that same origin. The body is a complete snapshot of up to 50 products (including an empty complete feed for removal). Use the actual UTC snapshot generation time, not a future time or a date more than 24 hours old. Example (replace the timestamp with the genuine snapshot time):

```json
{
  "complete": true,
  "updatedAt": "2027-01-01T00:00:00Z",
  "products": [
    {
      "sku": "SHIRT-01",
      "name": "Men's navy checked shirt",
      "category": "clothing",
      "description": "Cotton",
      "currency": "INR",
      "price": 899,
      "availability": "in_stock",
      "url": "https://yourstore.com/products/shirt",
      "images": [],
      "attributes": {},
      "variants": [
        {
          "sku": "SHIRT-01-M",
          "size": "M",
          "color": "navy",
          "shade": "",
          "price": 899,
          "availability": "in_stock",
          "url": "https://yourstore.com/products/shirt?variant=medium"
        }
      ]
    }
  ]
}
```

Each feed URL and SKU form a stable identity within the authenticated merchant workspace. Repeated unchanged snapshots do not duplicate products. A new snapshot changes the product version and preserves its ID (including existing post mappings). An absent item is made unverified, not destroyed. An archived item is not restored automatically. Manual product editing cannot overwrite feed-managed records. A feed's facts automatically become unusable for replies 24 hours after generation, even if the merchant never refreshes. This is a freshness limit, not a guarantee that inventory has not changed in the meantime.

The network request is bounded, pins public IPv4 for TLS, does not follow redirects, and respects robots restrictions. The full document is validated before writing; writes occur under a workspace lock in one DB transaction. No credentials, order history or customer data are requested from the shop.

## Safe preview

Under Catalog & knowledge, use Preview a grounded reply with an example customer question. Enter a connected Instagram media ID if testing a mapped Reel. The standard preview uses the same catalog decision function as the live pipeline and does not send a DM or use paid AI. A configured AI provider adds an explicit, owner-only optional model test with a small diagnostic rate limit. It uses the existing structured decision validation and returns the actual reported calls/token usage. A deterministic decision can skip a model call. Model failure is shown as a handoff, not invented product information.

Production OpenAI configuration remains server-side: OPENAI_API_KEY and NARRIAL_SALES_OPENAI_MODEL must both be set. Do not commit keys or expose them in the frontend. Verify the model is available for the configured account before using customer data; a successful build does not prove live provider access. This implementation does not change live sending permissions or activate automation.

## Test and release

- Test with two isolated workspaces, a current feed, an updated price, missing/archived products, and an invalid/stale feed.
- Verify replies use only the current workspace's verified facts, that a queued reply is rejected when its fact version or freshness changes, and that the safe preview does not send.
- Check real store authorization, live provider response and recipient delivery separately. Paid hosting/database upgrade and official platform app approvals are still separate launch requirements.
