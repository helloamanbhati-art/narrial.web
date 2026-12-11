import type { WorkspaceRole } from '@narrial/contracts'
import type { WorkspaceAccessRecord, WorkspaceAccessStore } from './workspace-auth.js'

type QueryResult<Row> = Readonly<{ rows: Row[] }>
export interface ParameterizedQueryClient {
  query<Row>(text: string, values: unknown[]): Promise<QueryResult<Row>>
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
