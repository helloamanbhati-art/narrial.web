import { createCoordination } from './redis/coordination.js'
import { QueueWake } from './sales/queue-wake.js'
import { parseDatabaseConfig } from '@narrial/database'
import { Pool } from 'pg'
import { createClerkIdentityResolver } from './auth/clerk-identity.js'
import { createCurrentWorkspaceService } from './auth/current-workspace.js'
import { createPostgresCurrentWorkspaceStore, createPostgresWorkspaceAccessStore } from './auth/postgres-workspace-access-store.js'
import { createWorkspaceAuthorizer } from './auth/workspace-auth.js'
import { parseMetaConfig } from './meta/config.js'
import { createPostgresInstagramConnectionStore } from './meta/connection-store.js'
import { createInstagramAuthorizationService } from './meta/instagram-authorization.js'
import { createInstagramCallbackService } from './meta/instagram-callback.js'
import { createInstagramStatusService } from './meta/instagram-status.js'
import { createMetaClient } from './meta/meta-client.js'
import { createPostgresOauthTransactionStore } from './meta/postgres-oauth-transaction-store.js'
import { createApiRequestHandler, createApiServer } from './server.js'
import { createSalesRoutes } from './sales/routes.js'
import { allowedAccounts } from './sales/pipeline.js'
import { openAiSalesModel } from './sales/model.js'
import { websiteModel } from './sales/website-learning.js'

export function createApiRuntime(environment: NodeJS.ProcessEnv = process.env) {
  const databaseConfig = parseDatabaseConfig(environment)
  const metaConfig = parseMetaConfig(environment)
  const pool = new Pool({ connectionString: databaseConfig.url })
  const authorizedParties = (environment.CLERK_AUTHORIZED_PARTIES ?? 'http://localhost:5173')
    .split(',').map((value) => value.trim()).filter(Boolean)
  const corsAllowedOrigins = (environment.CORS_ALLOWED_ORIGINS ?? 'http://localhost:5173')
    .split(',').map((value) => value.trim()).filter(Boolean)
  const identityResolver = createClerkIdentityResolver({
    secretKey: environment.CLERK_SECRET_KEY ?? '',
    publishableKey: environment.VITE_CLERK_PUBLISHABLE_KEY ?? '',
    authorizedParties,
  })
  const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(pool))
  const transactionStore = createPostgresOauthTransactionStore(pool)
  const connectionStore = createPostgresInstagramConnectionStore(pool)
  const metaClient = createMetaClient(metaConfig)
  const instagramAuthorization = createInstagramAuthorizationService({ config: metaConfig, authorizer, transactionStore })
  const instagramCallback = createInstagramCallbackService({
    config: metaConfig, authorizer, transactionStore, connectionStore, metaClient,
  })
  const instagramStatus = createInstagramStatusService(
    authorizer,
    connectionStore,
    metaConfig.tokenEncryptionKey,
    metaClient.getProfilePictureUrl,
    metaClient.getBusinessProfile,
  )
  const currentWorkspace = createCurrentWorkspaceService(createPostgresCurrentWorkspaceStore(pool))
  const redis = createCoordination(environment)
  const wake = {
    DM: new QueueWake(() => redis.publish('DM')),
    COMMENT: new QueueWake(() => redis.publish('COMMENT')),
  }
  const sales = createSalesRoutes({ db: pool, wake, counts: redis.counts, authorizer, identityResolver, connections: connectionStore, meta: metaClient,
    websiteModel: websiteModel(environment),
    encryptionKey: metaConfig.tokenEncryptionKey, accounts: allowedAccounts(environment), aiConfigured: Boolean(openAiSalesModel(environment)), model: openAiSalesModel(environment) })
  const dependencies = { identityResolver, instagramAuthorization, instagramCallback, instagramStatus, currentWorkspace, corsAllowedOrigins,
    sales, salesLinks: pool, instagramWebhook: { db: pool, config: metaConfig, wake } }
  const server = createApiServer(dependencies)
  const requestHandler = createApiRequestHandler(dependencies)

  return { pool, requestHandler, server, wake, redis, commentDelivery: {
    poll: redis.poll,
    db: pool, meta: metaClient, encryptionKey: metaConfig.tokenEncryptionKey,
    accounts: allowedAccounts(environment), trackingOrigin: new URL(metaConfig.redirectUri).origin,
  } }
}
