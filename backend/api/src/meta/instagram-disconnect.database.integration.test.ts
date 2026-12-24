import { createHash, randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import type { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPostgresWorkspaceAccessStore } from '../auth/postgres-workspace-access-store.js'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { createApiServer } from '../server.js'
import { createPostgresInstagramConnectionStore } from './connection-store.js'
import { createInstagramStatusService } from './instagram-status.js'
import { createPostgresOauthTransactionStore } from './postgres-oauth-transaction-store.js'
import { encryptAccessToken } from './token-encryption.js'

const workspaceId = '00000000-0000-0000-0000-000000000001'
const owner = 'owner'
const key = Buffer.alloc(32, 7)
const migrations = new URL('../../../db/migrations/', import.meta.url)

describe('Instagram workspace disconnect', () => {
  let database: PGlite

  beforeAll(async () => {
    database = new PGlite()
    for (const file of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
      await database.exec(await readFile(new URL(file, migrations), 'utf8'))
    }
    await database.query(
      'insert into workspaces (id, name, owner_clerk_user_id) values ($1, $2, $3)',
      [workspaceId, 'Narrial', owner],
    )
    await database.query(
      "insert into workspace_members (workspace_id, clerk_user_id, role) values ($1, $2, 'OPERATOR')",
      [workspaceId, 'operator'],
    )
  }, 60_000)

  afterAll(async () => { await database.close() }, 30_000)

  it('removes credentials, rejects old authorizations, and allows a fresh connection', async () => {
    const query = database.query.bind(database)
    const pool = { query, async connect() { return { query, release() {} } } } as unknown as Pool
    const store = createPostgresInstagramConnectionStore(pool)
    const oauth = createPostgresOauthTransactionStore({
      query: <Row extends Record<string, unknown>>(sql: string, values: readonly unknown[]) =>
        database.query<Row>(sql, [...values]),
    })
    const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(database))
    const instagramStatus = createInstagramStatusService(authorizer, store, key, async () => null)

    async function authorize() {
      const id = randomUUID()
      const stateHash = createHash('sha256').update(id).digest('hex')
      await oauth.create({ id, workspaceId, clerkUserId: owner, stateHash, expiresAt: new Date(Date.now() + 60_000) })
      const transaction = await oauth.consume(stateHash)
      expect(transaction?.id).toBe(id)
      return id
    }
    const connection = {
      workspaceId, clerkUserId: owner, externalAccountId: '17841400000000000',
      username: 'narrialai', grantedScopes: ['instagram_basic'], expiresAt: null,
      encryptedToken: encryptAccessToken('test-instagram-token', key), correlationId: randomUUID(),
    }
    await store.save({ ...connection, authorizationId: await authorize() })
    const oldAuthorization = await authorize()
    const server = createApiServer({
      identityResolver: { async resolve(request) {
        const clerkUserId = request.headers.authorization?.slice('Bearer '.length)
        return clerkUserId ? { clerkUserId } : null
      } },
      instagramAuthorization: { async authorize() { throw new Error('Unexpected request') } },
      instagramStatus,
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected TCP address')
      const url = `http://127.0.0.1:${address.port}/api/workspaces/${workspaceId}/integrations/instagram`
      const disconnect = (actor: string) => fetch(`${url}/disconnect`, {
        method: 'POST', headers: { Authorization: `Bearer ${actor}` },
      })
      expect((await disconnect('operator')).status).toBe(403)
      expect(await store.get(workspaceId)).toMatchObject({ status: { state: 'ACTIVE' } })

      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await disconnect(owner)
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ data: null })
      }
      const status = await fetch(url, { headers: { Authorization: `Bearer ${owner}` } })
      expect(await status.json()).toEqual({ data: null })
      expect((await query('select connection_id from instagram_connection_credentials')).rows).toEqual([])
      expect((await query('select state, granted_scopes from channel_connections')).rows)
        .toEqual([{ state: 'DISCONNECTED', granted_scopes: [] }])
      expect((await query("select actor_clerk_user_id from audit_events where action = 'instagram.connection.disconnected'")).rows)
        .toEqual([{ actor_clerk_user_id: owner }])

      await expect(store.save({ ...connection, authorizationId: oldAuthorization })).rejects.toThrow('authorization was canceled')
      await store.save({ ...connection, authorizationId: await authorize() })
      expect(await store.get(workspaceId)).toMatchObject({ status: { state: 'ACTIVE', username: 'narrialai' } })
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  }, 15_000)
})
