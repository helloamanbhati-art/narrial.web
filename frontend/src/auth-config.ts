export function getClerkPublishableKey(
  publishableKey: string | undefined,
  isProductionHost: boolean,
): string {
  if (!publishableKey) {
    throw new Error(
      'VITE_CLERK_PUBLISHABLE_KEY is not configured. Add it to the deployment environment and redeploy.',
    )
  }

  if (isProductionHost && !publishableKey.startsWith('pk_live_')) {
    throw new Error('Production requires a Clerk pk_live_ publishable key.')
  }

  return publishableKey
}
