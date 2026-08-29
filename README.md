# narrial.web

## Authentication

Copy `.env.example` to `.env.local` for local development and set
`VITE_CLERK_PUBLISHABLE_KEY` to the Clerk publishable key.

For the production deployment, configure `VITE_CLERK_PUBLISHABLE_KEY` in the
hosting provider with the Clerk production key (`pk_live_...`) and redeploy.
