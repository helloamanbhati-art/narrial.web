import type { Pool, PoolClient } from 'pg'

export type Db = Pick<PoolClient, 'query'>
export type Database = Db & Pick<Pool, 'connect'>

// The conversation timestamp also advances on public comments. Only a later
// message in the private thread can supersede a pending DM.
export async function hasNewerMessage(db: Db, workspace: string, conversation: string, time: Date) {
  const result = await db.query(`select 1 from sales_inquiries
    where workspace_id=$1 and conversation_id=$2 and kind in ('DM','HUMAN') and occurred_at>$3 limit 1`,
  [workspace, conversation, time])
  return result.rows.length > 0
}

export async function transaction<T>(db: Database, fn: (client: Db) => Promise<T>): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('begin')
    const value = await fn(client)
    await client.query('commit')
    return value
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}

export function problem(status: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { status, code })
}

export function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
export const igId = /^\d{1,30}$/

export async function audit(db: Db, workspace: string, actor: string, action: string, id: string, requestId: string) {
  await db.query(`insert into audit_events (workspace_id, actor_clerk_user_id, action, target_type, target_id, correlation_id)
    values ($1,$2,$3,'instagram_sales',$4,$5)`, [workspace, actor, action, id, requestId])
}
