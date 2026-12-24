import type { OauthTransactionStore } from './instagram-authorization.js'

type QueryClient = Readonly<{
  query<Row extends Record<string, unknown> = Record<string, unknown>>(text: string, values: readonly unknown[]): Promise<Readonly<{ rows: Row[] }>>
}>

export function createPostgresOauthTransactionStore(client: QueryClient): OauthTransactionStore {
  return {
    async create(transaction) {
      await client.query(
        `insert into instagram_oauth_transactions
           (id, workspace_id, clerk_user_id, state_hash, expires_at)
         values ($1::uuid, $2::uuid, $3::text, $4::text, $5::timestamptz)`,
        [transaction.id, transaction.workspaceId, transaction.clerkUserId, transaction.stateHash, transaction.expiresAt],
      )
    },
    async consume(stateHash) {
      const result = await client.query<{ id: string; workspace_id: string; clerk_user_id: string }>(
        `update instagram_oauth_transactions
            set used_at = now()
          where state_hash = $1::text
            and used_at is null
            and expires_at > now()
        returning id::text, workspace_id::text, clerk_user_id`,
        [stateHash],
      )
      const row = result.rows[0]
      return row ? { id: row.id, workspaceId: row.workspace_id, clerkUserId: row.clerk_user_id } : null
    },
  }
}
