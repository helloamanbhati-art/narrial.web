export type MetaConfig = Readonly<{
  appId: string
  appSecret: string
  redirectUri: string
  webhookVerifyToken: string
  tokenEncryptionKey: Uint8Array
  authorizationEndpoint: string
  tokenEndpoint: string
  graphEndpoint: string
  webAppUrl: string
}>

const defaultAuthorizationEndpoint = 'https://www.instagram.com/oauth/authorize'

export function parseMetaConfig(environment: Readonly<Record<string, string | undefined>>): MetaConfig {
  const appId = environment.META_APP_ID?.trim() ?? ''
  if (!/^\d{5,30}$/.test(appId)) throw new Error('META_APP_ID must be a numeric Meta application ID')

  const appSecret = environment.META_APP_SECRET?.trim() ?? ''
  if (appSecret.length < 16) throw new Error('META_APP_SECRET is missing or invalid')

  const redirectUri = parseHttpsUrl(environment.META_INSTAGRAM_REDIRECT_URI, 'META_INSTAGRAM_REDIRECT_URI')
  const webhookVerifyToken = environment.META_WEBHOOK_VERIFY_TOKEN?.trim() ?? ''
  if (webhookVerifyToken.length < 32) throw new Error('META_WEBHOOK_VERIFY_TOKEN must contain at least 32 characters')

  let tokenEncryptionKey: Uint8Array
  try {
    tokenEncryptionKey = Buffer.from(environment.META_TOKEN_ENCRYPTION_KEY ?? '', 'base64')
  } catch {
    throw new Error('META_TOKEN_ENCRYPTION_KEY must be valid Base64')
  }
  if (tokenEncryptionKey.byteLength !== 32) throw new Error('META_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes')

  const authorizationEndpoint = environment.META_AUTHORIZATION_ENDPOINT
    ? parseHttpsUrl(environment.META_AUTHORIZATION_ENDPOINT, 'META_AUTHORIZATION_ENDPOINT')
    : defaultAuthorizationEndpoint

  const tokenEndpoint = environment.META_TOKEN_ENDPOINT
    ? parseHttpsUrl(environment.META_TOKEN_ENDPOINT, 'META_TOKEN_ENDPOINT')
    : 'https://api.instagram.com/oauth/access_token'
  const graphEndpoint = environment.META_GRAPH_ENDPOINT
    ? parseHttpsUrl(environment.META_GRAPH_ENDPOINT, 'META_GRAPH_ENDPOINT')
    : 'https://graph.instagram.com/'
  const webAppUrl = environment.NARRIAL_WEB_APP_URL
    ? parseHttpsUrl(environment.NARRIAL_WEB_APP_URL, 'NARRIAL_WEB_APP_URL')
    : 'http://localhost:5173/'

  return { appId, appSecret, redirectUri, webhookVerifyToken, tokenEncryptionKey, authorizationEndpoint, tokenEndpoint, graphEndpoint, webAppUrl }
}

function parseHttpsUrl(value: string | undefined, name: string): string {
  try {
    const url = new URL(value ?? '')
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error('invalid URL')
    return url.toString()
  } catch {
    throw new Error(`${name} must be a valid HTTPS URL`)
  }
}
