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

## Sales worker

Run `npm run start:sales-worker` as a persistent background service (for example, a Render Background Worker). Use `backend/api/Dockerfile` with that command override. Set `DATABASE_URL` to the same PostgreSQL database as the API. Give both services the same Meta configuration and token encryption key, including the exact public API callback in `META_INSTAGRAM_REDIRECT_URI`. The sales worker uses the callback origin for `/api/sales-links/{id}` redirects.

Set `NARRIAL_SALES_SEND_ACCOUNTS` on both services for approved sending accounts. An empty list disables provider sends. For model-assisted sales, configure `OPENAI_API_KEY` and `NARRIAL_SALES_OPENAI_MODEL` on the worker and set the model-readiness configuration on the API to match if it advertises model availability. Test `/api/webhooks/instagram` and a tracked-link route through the same public API origin.

`npm run start:worker` checks the separate BullMQ foundation via `REDIS_URL`. Instagram sales jobs are persisted in PostgreSQL and consumed by `start:sales-worker`.

### Enable Instagram comment replies

1. Build the release with `npm run build`. Stop older API and sales worker processes for the migration. With the target `DATABASE_URL` set in the release environment, run `npm run db:migrate` once. Migration `0008_instagram_comment_replies` allows one private reply and one public reply per comment. Deploy the new API and sales worker together, then the frontend.
2. Give both server processes the same Meta settings, database and encryption key. Set `NARRIAL_SALES_SEND_ACCOUNTS` to the approved numeric Instagram professional account IDs, separated by commas. Restart both services after changing the list. Keep `npm run start:sales-worker` running. Hosting the frontend and API alone leaves replies queued.
3. In [Meta webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup), configure the Instagram callback at `https://<public-api-host>/api/webhooks/instagram`, verify with the API's `META_WEBHOOK_VERIFY_TOKEN`, and subscribe the app to `comments` and `messages`. Use the same app as Unified Login. Connect Instagram with `instagram_basic`, `instagram_manage_comments`, and `instagram_manage_messages`. Publishing and resuming request the account subscription automatically.
4. In Automations, create a comment rule for one post or Reel, choose a unique test keyword, review the public and private text, and publish. Use a different authorized tester account to leave a new top-level comment. Verify one hit in Automations and the separate delivery statuses in Inbox. Confirm the same keyword on another post does not trigger this rule. Edit the rule to cover all posts and Reels, republish, and test with a new comment.

If the rule has no hits, check signed webhook delivery in Meta and the chosen account, post and keyword. If it has hits with no replies, check the delay, Inbox errors, worker logs, database and the worker's approved account list. Review unknown outcomes in Instagram before retrying manually.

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
