import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPostgresAuditStore } from '../audit/postgres-audit-store.js'
import { runAuditedMutation } from '../audit/protected-mutation.js'
import { createPostgresWorkspaceAccessStore } from './postgres-workspace-access-store.js'
import { createWorkspaceAuthorizer } from './workspace-auth.js'

const migrationsDirectory = fileURLToPath(new URL('../../../db/migrations/', import.meta.url))
const workspaceA = '00000000-0000-0000-0000-000000000001'
const workspaceB = '00000000-0000-0000-0000-000000000002'

describe('workspace-auth audit database integration', () => {
  let database: PGlite

  beforeAll(async () => {
    database = new PGlite()
    for (const file of (await readdir(migrationsDirectory)).filter((name) => name.endsWith('.sql')).sort()) {
      await database.exec(await readFile(`${migrationsDirectory}/${file}`, 'utf8'))
    }
    await database.exec(`
      insert into workspaces (id, name, owner_clerk_user_id) values
        ('${workspaceA}', 'Workspace A', 'owner-a'),
        ('${workspaceB}', 'Workspace B', 'owner-b');
      insert into workspace_members (workspace_id, clerk_user_id, role) values
        ('${workspaceA}', 'operator-a', 'OPERATOR'),
        ('${workspaceA}', 'viewer-a', 'VIEWER');
    `)
  }, 60_000)

  afterAll(async () => {
    await database.close()
  }, 30_000)

  it('derives owner and member roles from the tenant-safe schema', async () => {
    const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(database))

    await expect(authorizer.authorize({ clerkUserId: 'owner-a' }, workspaceA, 'POLICY_MANAGE'))
      .resolves.toMatchObject({ workspaceId: workspaceA, role: 'OWNER' })
    await expect(authorizer.authorize({ clerkUserId: 'operator-a' }, workspaceA, 'DRAFT_APPROVE'))
      .resolves.toMatchObject({ workspaceId: workspaceA, role: 'OPERATOR' })
    await expect(authorizer.authorize({ clerkUserId: 'viewer-a' }, workspaceA, 'DRAFT_APPROVE'))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_CAPABILITY' })
  })

  it('does not resolve a user through a cross-workspace identifier', async () => {
    const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(database))

    await expect(authorizer.authorize({ clerkUserId: 'operator-a' }, workspaceB, 'WORKSPACE_READ'))
      .rejects.toMatchObject({ code: 'WORKSPACE_ACCESS_DENIED', status: 404 })
  })

  it('persists a correlated, redacted audit event after an authorized mutation', async () => {
    const authorizer = createWorkspaceAuthorizer(createPostgresWorkspaceAccessStore(database))

    await runAuditedMutation({
      authorizer,
      auditStore: createPostgresAuditStore(database),
      identity: { clerkUserId: 'owner-a' },
      requestedWorkspaceId: workspaceA,
      requiredCapability: 'POLICY_MANAGE',
      correlationId: 'req_database-1',
      action: 'reply_policy.updated',
      target: { type: 'reply_policy', id: 'policy-1' },
      before: { mode: 'APPROVAL_FIRST' },
      mutate: async () => ({
        value: undefined,
        after: { mode: 'AUTO_REPLY', accessToken: 'must-not-persist' },
      }),
    })

    const result = await database.query<{
      workspace_id: string
      actor_clerk_user_id: string
      correlation_id: string
      after_metadata: Record<string, unknown>
    }>('select workspace_id, actor_clerk_user_id, correlation_id, after_metadata from audit_events')
    expect(result.rows).toEqual([{
      workspace_id: workspaceA,
      actor_clerk_user_id: 'owner-a',
      correlation_id: 'req_database-1',
      after_metadata: { mode: 'AUTO_REPLY', accessToken: '[REDACTED]' },
    }])
    expect(JSON.stringify(result.rows)).not.toContain('must-not-persist')
  })
})
