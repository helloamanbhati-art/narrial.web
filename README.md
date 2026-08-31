# narrial.web

## Authentication

Narrial uses Clerk for login, signup, session persistence, and account controls.

For local development:

1. Copy `.env.example` to `.env.local`.
2. In the Clerk Dashboard, open the development instance and copy its
   publishable key (`pk_test_...`) from **API keys**.
3. Set `VITE_CLERK_PUBLISHABLE_KEY` in `.env.local`.
4. Run `npm install`, then `npm run dev`.

For a production deployment:

1. In the Clerk Dashboard, create or activate the **Production** instance.
2. Configure the final production domain and complete every DNS/certificate
   item shown by Clerk.
3. Copy the production publishable key (`pk_live_...`) from **API keys**.
4. In the hosting provider's project settings, create an environment variable
   named `VITE_CLERK_PUBLISHABLE_KEY` with that `pk_live_...` value. Apply it to
   the production environment, then redeploy from `main`.
5. Use `npm run build` as the build command and `dist` as the output directory.
6. On the live domain, create a fresh account, sign out, log back in, and confirm
   the profile button appears after both flows.

The app intentionally refuses to start when the key is missing, or when a
non-local production deployment is given a `pk_test_...` key. Never add a Clerk
secret key (`sk_...`) to this frontend or commit any real key to Git.

Official setup references:

- https://clerk.com/docs/react/getting-started/quickstart
- https://clerk.com/docs/guides/development/deployment/production
