import type { WorkspaceRole } from '@narrial/contracts'
import type { WorkspaceAccessRecord, WorkspaceAccessStore } from './workspace-auth.js'
import type { CurrentWorkspaceStore } from './current-workspace.js'

type QueryResult<Row> = Readonly<{ rows: Row[] }>
export interface ParameterizedQueryClient {
  query<Row>(text: string, values: unknown[]): Promise<QueryResult<Row>>
}

interface TransactionalQueryClient extends ParameterizedQueryClient {
  connect(): Promise<ParameterizedQueryClient & { release(): void }>
}

export function createPostgresCurrentWorkspaceStore(client: TransactionalQueryClient): CurrentWorkspaceStore {
  return {
    async findForUser(clerkUserId) {
      const result = await client.query<{ workspace_id: string; name: string; role: WorkspaceRole }>(
        `select w.id::text as workspace_id,
                w.name,
                case when w.owner_clerk_user_id = $1 then 'OWNER'::workspace_role else wm.role end as role
           from workspaces w
           left join workspace_members wm
             on wm.workspace_id = w.id and wm.clerk_user_id = $1
          where w.owner_clerk_user_id = $1 or wm.clerk_user_id is not null
          order by case when w.owner_clerk_user_id = $1 then 0 else 1 end, w.created_at
          limit 1`,
        [clerkUserId],
      )
      const row = result.rows[0]
      return row ? { id: row.workspace_id, name: row.name, role: row.role } : null
    },
    async createForUser(clerkUserId) {
      const transaction = await client.connect()
      try {
        await transaction.query('begin', [])
        await transaction.query('select pg_advisory_xact_lock(hashtext($1))', [clerkUserId])
        const existing = await transaction.query<{ workspace_id: string; name: string; role: WorkspaceRole }>(
          `select id::text as workspace_id, name, 'OWNER'::workspace_role as role
             from workspaces where owner_clerk_user_id = $1 order by created_at limit 1`, [clerkUserId],
        )
        const result = existing.rows[0] ? existing : await transaction.query<{ workspace_id: string; name: string; role: WorkspaceRole }>(
          `insert into workspaces (name, owner_clerk_user_id)
           values ('Narrial workspace', $1)
           returning id::text as workspace_id, name, 'OWNER'::workspace_role as role`, [clerkUserId],
        )
        await transaction.query('commit', [])
        const row = result.rows[0]
        if (!row) throw new Error('Workspace creation did not return a workspace')
        return { id: row.workspace_id, name: row.name, role: row.role }
      } catch (error) {
        await transaction.query('rollback', [])
        throw error
      } finally {
        transaction.release()
      }
    },
  }
}

type AccessRow = {
  workspace_id: string
  clerk_user_id: string
  role: WorkspaceRole
}

export function createPostgresWorkspaceAccessStore(client: ParameterizedQueryClient): WorkspaceAccessStore {
  return {
    async findAccess(workspaceId, clerkUserId): Promise<WorkspaceAccessRecord | null> {
      const result = await client.query<AccessRow>(
        `select w.id::text as workspace_id,
                $2::text as clerk_user_id,
                case when w.owner_clerk_user_id = $2 then 'OWNER'::workspace_role else wm.role end as role
           from workspaces w
           left join workspace_members wm
             on wm.workspace_id = w.id and wm.clerk_user_id = $2
          where w.id = $1::uuid
            and (w.owner_clerk_user_id = $2 or wm.clerk_user_id is not null)
          limit 1`,
        [workspaceId, clerkUserId],
      )
      const row = result.rows[0]
      return row ? {
        workspaceId: row.workspace_id,
        clerkUserId: row.clerk_user_id,
        role: row.role,
      } : null
    },
  }
}
