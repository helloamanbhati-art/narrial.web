# Narrial deployment boundaries

Narrial remains one repository but produces three independent deployable services.

| Service | Source | Build | Runtime | Public domain |
|---|---|---|---|---|
| Frontend | `frontend` | `npm run build:frontend` | Static files | `https://narrial.in` |
| API backend | `backend/api` | `npm run build:backend` | `npm run start:backend` | `https://api-dev.narrial.in` |
| Sales worker | `backend/api` | `npm run build:backend` | `npm run start:sales-worker` | No public domain |

## Frontend

Build-time variables:

```dotenv
VITE_CLERK_PUBLISHABLE_KEY=
VITE_API_BASE_URL=https://api-dev.narrial.in
```

Container build:

```sh
docker build -f frontend/Dockerfile \
  --build-arg VITE_CLERK_PUBLISHABLE_KEY="$VITE_CLERK_PUBLISHABLE_KEY" \
  --build-arg VITE_API_BASE_URL="https://api-dev.narrial.in" \
  -t narrial-web .
```

No server secrets belong in the frontend deployment.

## API backend

Runtime variables:

```dotenv
PORT=3001
HOST=0.0.0.0
DATABASE_URL=
CLERK_SECRET_KEY=
VITE_CLERK_PUBLISHABLE_KEY=
CLERK_AUTHORIZED_PARTIES=https://narrial.in
CORS_ALLOWED_ORIGINS=https://narrial.in
META_APP_ID=
META_LOGIN_CONFIG_ID=
META_APP_SECRET=
META_INSTAGRAM_REDIRECT_URI=https://api-dev.narrial.in/api/integrations/instagram/callback
META_WEBHOOK_VERIFY_TOKEN=
META_TOKEN_ENCRYPTION_KEY=
NARRIAL_SALES_SEND_ACCOUNTS=
NARRIAL_WEB_APP_URL=https://narrial.in
```

Container build:

```sh
docker build -f backend/api/Dockerfile -t narrial-api .
```

Run database migrations as a release step before starting a newly deployed API:

```sh
npm run db:migrate
```

Do not run migrations concurrently from multiple API replicas.

The dashboard website connector requires migration `0009_website_connections`. See [website setup and model settings](docs/website-connection.md) for supported providers, request timeouts and verification.

## Sales worker

For a published chat, send a matching DM from a different Instagram account and check the Automations list. A queued reply has matched the trigger. A sent reply has a confirmed Instagram message ID. Check the recipient inbox for delivery. If the result is unknown, check Instagram before retrying.

The DM runner checks the latest message in up to 25 Instagram conversations every 3 seconds for approved accounts with published chats. This fallback covers recent incoming text within five minutes when Meta allows conversation reads. It shares deduplication with signed webhooks and skips unmatched, paused and older messages. Keep the app-level `messages` webhook enabled for immediate replies and busy inboxes. Check logs for `instagram_webhook`, `instagram_dms_recovered` and `instagram_dm_runner_error` (stage `conversations` for Meta read failures). Set `NARRIAL_DM_RUNNER=worker` on both processes if using standalone recovery.

One persistent `npm run start:backend` process can handle published chats, catalog DMs and published comment rules for accounts in `NARRIAL_SALES_SEND_ACCOUNTS`. Chat publication, resume and catalog activation request Instagram message notifications. The app-level webhook must also receive `messages`. Watch for `instagram_dm_runner_error` in API logs. The embedded DM runner processes queued messages and applies the existing 24-hour reply window. Review pending replies before enabling it.

To handle DMs exclusively in the standalone worker, set `NARRIAL_DM_RUNNER=worker` on the API. It defaults to the comment runner setting. The standalone worker remains responsible for catalog comments and scheduled retention cleanup. For optional model assistance, configure `OPENAI_API_KEY` and `NARRIAL_SALES_OPENAI_MODEL` where DMs are processed. Otherwise the assistant uses catalog and policy rules.

Run `npm run start:sales-worker` as a persistent background service (for example, a Render Background Worker). Use `backend/api/Dockerfile` with that command override. Set `DATABASE_URL` to the same PostgreSQL database as the API. Give both services the same Meta configuration and token encryption key, including the exact public API callback in `META_INSTAGRAM_REDIRECT_URI`. The sales worker uses the callback origin for `/api/sales-links/{id}` redirects.

Set `NARRIAL_SALES_SEND_ACCOUNTS` on both services for approved sending accounts. An empty list disables provider sends. For model-assisted sales, configure `OPENAI_API_KEY` and `NARRIAL_SALES_OPENAI_MODEL` on the worker and set the model-readiness configuration on the API to match if it advertises model availability. Test `/api/webhooks/instagram` and a tracked-link route through the same public API origin.

`npm run start:worker` checks the separate BullMQ foundation via `REDIS_URL`. Instagram sales jobs are persisted in PostgreSQL and consumed by `start:sales-worker`.

### Optional Redis coordination

Use a shared server-only `REDIS_URL` and a unique `NARRIAL_REDIS_ENV` (1-32 lowercase letters, numbers or hyphens) on the API and sales worker. Production requires `rediss://`. All three switches default to `off`. Set each to `on` independently and restart the affected processes.

- `NARRIAL_REDIS_WAKE` publishes after commit and wakes a standalone sales worker. SQL polling covers missed hints.
- `NARRIAL_REDIS_RECOVERY` coordinates backup Graph reads across pollers. An outage skips these reads while signed webhooks and queued sends continue. For prolonged outages consolidate to one poller before disabling this switch.
- `NARRIAL_REDIS_SUMMARY` caches historical counts for 12-15 seconds. Access, readiness, queue and review checks stay live.

Inspect `sales_redis` counters in service logs. Run `npm test --workspace @narrial/api -- redis.integration.test` with `NARRIAL_TEST_REDIS_URL` set to an isolated Redis endpoint. See the [Redis plan](docs/tasks/redis/plan.md). BullMQ sales dispatch remains a proposal.

### Enable Instagram comment replies

1. Build the release with `npm run build`. Stop older API and sales worker processes for the migration. With the target `DATABASE_URL` set in the release environment, run `npm run db:migrate` once. Migration `0008_instagram_comment_replies` allows one private reply and one public reply per comment. Deploy the new API and sales worker together, then the frontend.
2. Set `NARRIAL_SALES_SEND_ACCOUNTS` to the approved numeric Instagram professional account IDs, separated by commas. The persistent Node API runs published comment jobs by default. For serverless APIs or multiple API replicas, set `NARRIAL_COMMENT_RUNNER=worker` on both services and run one persistent `npm run start:sales-worker` process. Use the same Meta settings, database, encryption key and approved accounts on both. Restart services after configuration changes.
3. In [Meta webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup), configure the Instagram callback at `https://<public-api-host>/api/webhooks/instagram`, verify with the API's `META_WEBHOOK_VERIFY_TOKEN`, and subscribe the app to `comments` and `messages`. Use the same app as Unified Login. Connect Instagram with `instagram_basic`, `instagram_manage_comments`, and `instagram_manage_messages`. Publishing and resuming request the account subscription automatically.
4. In Automations, create a comment rule for one post or Reel, choose a unique test keyword, review the public and private text, and publish. Use a different authorized tester account to leave a new top-level comment. Verify one hit in Automations and the separate delivery statuses in Inbox. Confirm the same keyword on another post does not trigger this rule. Edit the rule to cover all posts and Reels, republish, and test with a new comment.

The primary trigger is the signed webhook. While running, the comment service also checks Meta every 5 seconds for missed comments posted within the past five minutes. For all-post rules it checks up to 20 comments on each of the 25 most recent posts. For specific rules it checks one selected post per cycle in rotation. Keep webhook delivery enabled for older posts, high-volume threads and sleeping services. A delayed webhook shares the same receipt key as a recovered comment.

The runner wakes delivery after each committed event. The intervals above are normal check intervals while the service is running, not delivery guarantees. Recovery reads slow down on high Graph usage, errors or throttling. Keep an always-on process for prompt delivery. A sleeping API cannot poll, and the first webhook may have to wait for startup. Check `instagram_reply_timing` for the queue wait after a reply becomes due (`queueMs`), the delivery attempt including checks (`deliveryMs`), and elapsed time since the original event (`totalMs`, including configured delays).

Check Render logs for `instagram_webhook` (accepted events, comments and new matches), `instagram_comments_recovered`, `instagram_comment_runner_error` and `instagram_comment_delivery`. If a fresh test produces no webhook log, check the app-level Instagram callback and comments field in Meta. If it has hits with no replies, check the delay, Inbox errors, runner logs, database and approved account list. Review unknown outcomes in Instagram before retrying manually.

## Deployment order

1. Provision PostgreSQL and confirm connectivity for the API and sales worker.
2. Configure backend secrets in the hosting provider.
3. Apply migrations once.
4. Deploy the API and verify `/health`.
5. Build and deploy the frontend with its two public variables.
6. Point DNS and verify HTTPS.
7. Test Clerk sign-in and Instagram authorization.
8. Start the sales worker with provider sends disabled, verify its logs and queue processing, and obtain approval before enabling a controlled tester account.

## Vercel monorepo setup

Create two Vercel projects from this repository.

### Frontend project

- Root Directory: `frontend`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment: `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`

`VITE_API_BASE_URL` must be the HTTPS origin of the backend Vercel project. The
frontend `vercel.json` preserves the `/onboarding` route used after Instagram's
OAuth callback.

### API project

- Root Directory: `backend/api`
- Framework Preset: Other
- Enable **Include source files outside of the Root Directory in the Build Step**
- Use the repository `backend/api/vercel.json`
- Do not configure an Output Directory

The `api/[...path].ts` entry point exposes the Narrial API as a Vercel Function.
After deployment, `https://<backend-host>/health` must return
`{"service":"api","status":"ok"}` before configuring the frontend.

Set `META_INSTAGRAM_REDIRECT_URI` to the exact deployed backend callback URL:

```text
https://<backend-host>/api/integrations/instagram/callback
```

Register that exact value in the Meta app's valid OAuth redirect URIs. Set
`NARRIAL_WEB_APP_URL`, `CLERK_AUTHORIZED_PARTIES`, and `CORS_ALLOWED_ORIGINS` to
the exact deployed frontend origin.

1. In the Meta App Dashboard, open **App settings → Basic** and copy the App ID
   and App Secret to `META_APP_ID` and `META_APP_SECRET` in the API environment.
2. Open **Use cases → Instagram API → Customize → API setup with Unified login → Configure your app**.
   Create or select an Instagram-compatible configuration. In its preview,
   confirm that it requests only the Instagram account asset and these permissions:
   `instagram_basic`, `instagram_manage_comments`, and `instagram_manage_messages`.
   Narrial does not publish Instagram content or manage ads, so remove
   `instagram_content_publish`, `ads_read`, `ads_management`, and the ad account
   asset from the default configuration. To edit the assets, open
   **Facebook Login for Business → Configurations**, edit the configuration,
   and select only **Instagram accounts**.
3. Use the configuration, save the same HTTPS callback URL shown above, and set
   `META_LOGIN_CONFIG_ID` to the configuration ID shown in the dashboard or as
   `config_id` in its generated Login URL.

Narrial uses the resulting system-user access token on `graph.facebook.com`.
Select one Instagram professional account per connection. Preview the Meta
consent flow with a test account before inviting customers.

[Meta's Unified Login setup guide](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)

### Website catalog preview (merchant reviewed)

The Catalog & knowledge screen supports importing a public HTTPS store or product page into the existing workspace catalog. The owner confirms authorization, previews structured product information, selects records, and imports them as **unverified**. The scanner checks robots.txt conservatively, pins public IPv4 DNS results, rejects redirects and non-public addresses, fetches at most six additional same-origin product links, and applies request/time/size and workspace limits. It does not read private APIs, bypass login, or claim live inventory. Only structured product data with an explicit currency and a valid same-origin product link is imported; unavailable fields remain unknown. A merchant must confirm price, stock, variants and URLs before they can drive customer replies. Duplicate website product SKUs are rejected by the current catalog import transaction. A canonical product URL or merchant-provided JSON catalog remains a fallback when crawling is blocked or structured data is absent.

This is the public catalog preview path, not an authorized Shopify or WooCommerce integration or automatic sync. A reliable live stock connector requires a registered merchant authorization/data feed, platform-specific credentials, scoped token storage, and reconciliation. Do not enable AI claims of live stock from the snapshot alone. Existing catalog freshness, product evidence, workspace membership and approval gates remain authoritative.
