import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const migrationsDirectory = fileURLToPath(
  new URL('../../../db/migrations/', import.meta.url),
)

async function migrateEmptyDatabase(): Promise<PGlite> {
  const database = new PGlite()
  const migrationFiles = (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith('.sql'))
    .sort()
  for (const migrationFile of migrationFiles) {
    const migration = await readFile(`${migrationsDirectory}/${migrationFile}`, 'utf8')
    await database.exec(migration)
  }
  return database
}

async function seedReplyChain(database: PGlite): Promise<void> {
  await database.exec(`
    insert into workspaces (id, name, owner_clerk_user_id)
      values ('00000000-0000-0000-0000-000000000001', 'Narrial', 'user_owner');
    insert into channel_connections (id, workspace_id, provider, external_account_id)
      values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'INSTAGRAM', 'account-1');
    insert into media_items (id, workspace_id, connection_id, external_media_id, media_type)
      values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'media-1', 'POST');
    insert into contacts (id, workspace_id, connection_id, external_user_id, first_seen_at, last_seen_at)
      values ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'customer-1', now(), now());
    insert into comment_threads (id, workspace_id, connection_id, media_id, contact_id, root_external_comment_id)
      values ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', 'comment-1');
    insert into comments (id, workspace_id, connection_id, thread_id, contact_id, provider, external_comment_id, text, provider_created_at, provider_updated_at)
      values ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004', 'INSTAGRAM', 'comment-1', 'How much?', now(), now());
    insert into reply_drafts (id, workspace_id, comment_id, model_version, prompt_version, policy_version, intent, confidence, risk)
      values ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006', 'fake-v1', 'prompt-v1', 1, 'PRICE', 1, 'LOW');
  `)
}

describe('database-schema', () => {
  let database: PGlite

  beforeEach(async () => {
    database = await migrateEmptyDatabase()
  })

  afterEach(async () => {
    await database?.close()
  })

  it('applies the forward migration to an empty PostgreSQL database', async () => {
    const result = await database.query<{ table_name: string }>(
      `select table_name
       from information_schema.tables
       where table_schema = 'public'
       order by table_name`,
    )

    expect(result.rows.map(({ table_name }) => table_name)).toEqual(expect.arrayContaining([
      'workspaces',
      'workspace_members',
      'channel_connections',
      'media_items',
      'contacts',
      'comment_threads',
      'comments',
      'webhook_receipts',
      'knowledge_sources',
      'knowledge_facts',
      'reply_policies',
      'reply_drafts',
      'reply_actions',
      'audit_events',
      'daily_metrics',
      'automations',
      'automation_executions',
    ]))
  })

  it.each([
    ['comments', 'comments_provider_external_comment_unique'],
    ['webhook_receipts', 'webhook_receipts_provider_deduplication_unique'],
    ['reply_actions', 'reply_actions_workspace_idempotency_unique'],
  ])('defines the required %s deduplication constraint', async (_table, constraintName) => {
    const result = await database.query<{ constraint_name: string }>(
      `select constraint_name
       from information_schema.table_constraints
       where constraint_schema = 'public' and constraint_name = $1`,
      [constraintName],
    )

    expect(result.rows).toHaveLength(1)
  })

  it('rejects duplicate provider comment IDs', async () => {
    await seedReplyChain(database)

    await expect(database.exec(`
      insert into comments (workspace_id, connection_id, thread_id, contact_id, provider, external_comment_id, text, provider_created_at, provider_updated_at)
        values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004', 'INSTAGRAM', 'comment-1', 'Duplicate', now(), now());
    `)).rejects.toThrow('comments_provider_external_comment_unique')
  })

  it('rejects duplicate provider receipt keys', async () => {
    await database.exec(`
      insert into workspaces (id, name, owner_clerk_user_id)
        values ('00000000-0000-0000-0000-000000000001', 'Narrial', 'user_owner');
      insert into webhook_receipts (workspace_id, provider, deduplication_key, signature_valid, encrypted_body, expires_at)
        values ('00000000-0000-0000-0000-000000000001', 'INSTAGRAM', 'receipt-1', true, 'encrypted', now() + interval '90 days');
    `)

    await expect(database.exec(`
      insert into webhook_receipts (workspace_id, provider, deduplication_key, signature_valid, encrypted_body, expires_at)
        values ('00000000-0000-0000-0000-000000000001', 'INSTAGRAM', 'receipt-1', true, 'encrypted', now() + interval '90 days');
    `)).rejects.toThrow('webhook_receipts_provider_deduplication_unique')
  })

  it('rejects duplicate workspace idempotency keys', async () => {
    await seedReplyChain(database)
    await database.exec(`
      insert into reply_actions (workspace_id, draft_id, comment_id, type, final_text, idempotency_key)
        values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000006', 'PUBLIC_REPLY', 'It costs 100.', 'approve-1');
    `)

    await expect(database.exec(`
      insert into reply_actions (workspace_id, draft_id, comment_id, type, final_text, idempotency_key)
        values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000006', 'PUBLIC_REPLY', 'Duplicate', 'approve-1');
    `)).rejects.toThrow('reply_actions_workspace_idempotency_unique')
  })

  it('rejects relationships that cross workspace boundaries', async () => {
    await seedReplyChain(database)
    await database.exec(`
      insert into workspaces (id, name, owner_clerk_user_id)
        values ('00000000-0000-0000-0000-000000000008', 'Other tenant', 'other_owner');
    `)

    await expect(database.exec(`
      insert into media_items (workspace_id, connection_id, external_media_id, media_type)
        values ('00000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000002', 'cross-tenant-media', 'POST');
    `)).rejects.toThrow('media_items_workspace_connection_fk')
  })
})
