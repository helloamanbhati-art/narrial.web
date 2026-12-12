import { parseDatabaseConfig } from '@narrial/database'
import { Pool } from 'pg'
import { createClerkIdentityResolver } from './auth/clerk-identity.js'
import { createPostgresCurrentWorkspaceStore, createPostgresWorkspaceAccessStore } from './auth/postgres-workspace-access-store.js'
import { createCurrentWorkspaceService } from './auth/current-workspace.js'
import { createWorkspaceAuthorizer } from './auth/workspace-auth.js'
import { parseMetaConfig } from './meta/config.js'
import { createInstagramAuthorizationService } from './meta/instagram-authorization.js'
import { createPostgresOauthTransactionStore } from './meta/postgres-oauth-transaction-store.js'
import { createPostgresInstagramConnectionStore } from './meta/connection-store.js'
import { createInstagramCallbackService } from './meta/instagram-callback.js'
import { createInstagramStatusService } from './meta/instagram-status.js'
import { createMetaClient } from './meta/meta-client.js'
import { createApiServer } from './server.js'

const port = Number.parseInt(process.env.PORT ?? '3001', 10)
const databaseConfig = parseDatabaseConfig(process.env)
const metaConfig = parseMetaConfig(process.env)
const pool = new Pool({ connectionString: databaseConfig.url })
const authorizedParties = (process.env.CLERK_AUTHORIZED_PARTIES ?? 'http://localhost:5173')
  .split(',').map((value) => value.trim()).filter(Boolean)
const corsAllowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:5173')
  .split(',').map((value) => value.trim()).filter(Boolean)
const identityResolver = createClerkIdentityResolver({
  secretKey: process.env.CLERK_SECRET_KEY ?? '',
  publishableKey: process.env.VITE_CLERK_PUBLISHABLE_KEY ?? '',
  authorizedParties,
})
const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(pool))
const transactionStore = createPostgresOauthTransactionStore(pool)
const connectionStore = createPostgresInstagramConnectionStore(pool)
const instagramAuthorization = createInstagramAuthorizationService({
  config: metaConfig,
  authorizer,
  transactionStore,
})
const instagramCallback = createInstagramCallbackService({
  config: metaConfig,
  authorizer,
  transactionStore,
  connectionStore,
  metaClient: createMetaClient(metaConfig),
})
const instagramStatus = createInstagramStatusService(authorizer, connectionStore)
const currentWorkspace = createCurrentWorkspaceService(createPostgresCurrentWorkspaceStore(pool))
const server = createApiServer({ identityResolver, instagramAuthorization, instagramCallback, instagramStatus, currentWorkspace, corsAllowedOrigins })

const host = process.env.HOST ?? '0.0.0.0'
server.listen(port, host, () => {
  console.info(`Narrial API listening on ${host}:${port}`)
})

async function shutdown() {
  server.close()
  await pool.end()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
