import { randomUUID } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import type { EncryptedToken } from './token-encryption.js'

export type SaveInstagramConnection = Readonly<{
  workspaceId: string
  clerkUserId: string
  externalAccountId: string
  username: string | null
  grantedScopes: readonly string[]
  expiresAt: Date | null
  encryptedToken: EncryptedToken
  correlationId: string
}>

export type InstagramConnectionStatus = Readonly<{
  state: string
  externalAccountId: string
  username: string | null
  grantedScopes: readonly string[]
  expiresAt: string | null
  requiresReauthorization: boolean
}>

export interface InstagramConnectionStore {
  save(input: SaveInstagramConnection): Promise<void>
  get(workspaceId: string): Promise<InstagramConnectionStatus | null>
}

export class InstagramConnectionConflictError extends Error {
  readonly code = 'INSTAGRAM_ACCOUNT_ALREADY_CONNECTED'
  readonly status = 409
}

export function createPostgresInstagramConnectionStore(pool: Pool): InstagramConnectionStore {
  return {
    async save(input) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        await assertAccountAvailable(client, input.externalAccountId, input.workspaceId)
        const existing = await client.query<{ id: string }>(
          `select id::text from channel_connections where workspace_id = $1::uuid and provider = 'INSTAGRAM' for update`,
          [input.workspaceId],
        )
        const connectionId = existing.rows[0]?.id ?? randomUUID()
        if (existing.rows[0]) {
          await client.query(
            `update channel_connections
                set external_account_id = $2, account_username = $3, state = 'ACTIVE', granted_scopes = $4::text[],
                    expires_at = $5::timestamptz, last_health_checked_at = now(), updated_at = now(), version = version + 1
              where id = $1::uuid`,
            [connectionId, input.externalAccountId, input.username, input.grantedScopes, input.expiresAt],
          )
        } else {
          await client.query(
            `insert into channel_connections
              (id, workspace_id, provider, external_account_id, account_username, state, granted_scopes, expires_at, last_health_checked_at)
             values ($1::uuid, $2::uuid, 'INSTAGRAM', $3, $4, 'ACTIVE', $5::text[], $6::timestamptz, now())`,
            [connectionId, input.workspaceId, input.externalAccountId, input.username, input.grantedScopes, input.expiresAt],
          )
        }
        await client.query(
          `insert into instagram_connection_credentials
            (connection_id, encrypted_access_token, initialization_vector, authentication_tag, encryption_key_version)
           values ($1::uuid, $2, $3, $4, $5)
           on conflict (connection_id) do update set
             encrypted_access_token = excluded.encrypted_access_token,
             initialization_vector = excluded.initialization_vector,
             authentication_tag = excluded.authentication_tag,
             encryption_key_version = excluded.encryption_key_version,
             updated_at = now()`,
          [connectionId, input.encryptedToken.ciphertext, input.encryptedToken.initializationVector,
            input.encryptedToken.authenticationTag, input.encryptedToken.keyVersion],
        )
        await client.query(
          `insert into audit_events
            (workspace_id, actor_clerk_user_id, action, target_type, target_id, after_metadata, correlation_id)
           values ($1::uuid, $2, 'instagram.connection.completed', 'channel_connection', $3, $4::jsonb, $5)`,
          [input.workspaceId, input.clerkUserId, connectionId,
            JSON.stringify({ provider: 'INSTAGRAM', state: 'ACTIVE', scopeCount: input.grantedScopes.length }), input.correlationId],
        )
        await client.query('commit')
      } catch (error) {
        await client.query('rollback')
        throw error
      } finally {
        client.release()
      }
    },
    async get(workspaceId) {
      const result = await pool.query<{
        state: string
        external_account_id: string
        account_username: string | null
        granted_scopes: string[]
        expires_at: Date | null
      }>(
        `select state, external_account_id, account_username, granted_scopes, expires_at
           from channel_connections
          where workspace_id = $1::uuid and provider = 'INSTAGRAM'
          limit 1`,
        [workspaceId],
      )
      const row = result.rows[0]
      return row ? {
        state: row.state,
        externalAccountId: row.external_account_id,
        username: row.account_username,
        grantedScopes: row.granted_scopes,
        expiresAt: row.expires_at?.toISOString() ?? null,
        requiresReauthorization: row.state === 'REAUTH_REQUIRED' || (row.expires_at !== null && row.expires_at <= new Date()),
      } : null
    },
  }
}

async function assertAccountAvailable(client: PoolClient, externalAccountId: string, workspaceId: string) {
  const result = await client.query<{ workspace_id: string }>(
    `select workspace_id::text from channel_connections where provider = 'INSTAGRAM' and external_account_id = $1 limit 1`,
    [externalAccountId],
  )
  if (result.rows[0] && result.rows[0].workspace_id !== workspaceId) {
    throw new InstagramConnectionConflictError('This Instagram account is already connected to another workspace')
  }
}
