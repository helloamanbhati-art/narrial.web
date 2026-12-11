# Narrial deployment boundaries

Narrial remains one repository but produces three independent deployable services.

| Service | Source | Build | Runtime | Public domain |
|---|---|---|---|---|
| Frontend | `frontend` | `npm run build:frontend` | Static files | `https://narrial.in` |
| API backend | `backend/api` | `npm run build:backend` | `npm run start:backend` | `https://api-dev.narrial.in` |
| Worker | `backend/worker` | `npm run build:worker` | `npm run start:worker` | No public domain |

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
META_APP_SECRET=
META_INSTAGRAM_REDIRECT_URI=https://api-dev.narrial.in/api/integrations/instagram/callback
META_WEBHOOK_VERIFY_TOKEN=
META_TOKEN_ENCRYPTION_KEY=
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

## Worker

The worker uses `REDIS_URL` and has no public HTTP domain. Deploy it separately from the API so queue load cannot affect OAuth or webhook traffic.

```sh
docker build -f backend/worker/Dockerfile -t narrial-worker .
```

The current worker foundation reports queue health and exits; enable its long-running job processor before deploying it as a persistent production service.

## Deployment order

1. Provision PostgreSQL and Redis.
2. Configure backend secrets in the hosting provider.
3. Apply migrations once.
4. Deploy the API and verify `/health`.
5. Build and deploy the frontend with its two public variables.
6. Point DNS and verify HTTPS.
7. Test Clerk sign-in and Instagram authorization.
8. Deploy the worker after its persistent processor is enabled.
