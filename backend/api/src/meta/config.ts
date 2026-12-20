export type MetaConfig = Readonly<{
  appId: string
  loginConfigId: string
  appSecret: string
  redirectUri: string
  webhookVerifyToken: string
  tokenEncryptionKey: Uint8Array
  authorizationEndpoint: string
  tokenEndpoint: string
  graphEndpoint: string
  webAppUrl: string
}>

const defaultAuthorizationEndpoint = 'https://www.facebook.com/dialog/oauth'
const defaultLoginConfigId = '2250165855922031'

export function parseMetaConfig(environment: Readonly<Record<string, string | undefined>>): MetaConfig {
  const appId = environment.META_APP_ID?.trim() ?? ''
  if (!/^\d{5,30}$/.test(appId)) throw new Error('META_APP_ID must be a numeric Meta application ID')

  const loginConfigId = environment.META_LOGIN_CONFIG_ID?.trim() || defaultLoginConfigId
  if (!/^\d{5,30}$/.test(loginConfigId)) throw new Error('META_LOGIN_CONFIG_ID must be a numeric Facebook Login for Business configuration ID')

  const appSecret = environment.META_APP_SECRET?.trim() ?? ''
  if (!appSecret) throw new Error('META_APP_SECRET is missing')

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
    : 'https://graph.facebook.com/v27.0/oauth/access_token'
  const graphEndpoint = environment.META_GRAPH_ENDPOINT
    ? parseHttpsUrl(environment.META_GRAPH_ENDPOINT, 'META_GRAPH_ENDPOINT')
    : 'https://graph.facebook.com/v27.0/'
  const webAppUrl = environment.NARRIAL_WEB_APP_URL
    ? parseHttpsUrl(environment.NARRIAL_WEB_APP_URL, 'NARRIAL_WEB_APP_URL')
    : 'http://localhost:5173/'

  return { appId, loginConfigId, appSecret, redirectUri, webhookVerifyToken, tokenEncryptionKey, authorizationEndpoint, tokenEndpoint, graphEndpoint, webAppUrl }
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
