import type { ParameterizedQueryClient } from '../auth/postgres-workspace-access-store.js'
import type { AuditStore } from './protected-mutation.js'

export function createPostgresAuditStore(client: ParameterizedQueryClient): AuditStore {
  return {
    async append(event) {
      await client.query(
        `insert into audit_events
          (workspace_id, actor_clerk_user_id, action, target_type, target_id,
           before_metadata, after_metadata, correlation_id)
         values ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
        [
          event.workspaceId,
          event.actorClerkUserId,
          event.action,
          event.targetType,
          event.targetId,
          event.beforeMetadata ? JSON.stringify(event.beforeMetadata) : null,
          event.afterMetadata ? JSON.stringify(event.afterMetadata) : null,
          event.correlationId,
        ],
      )
    },
  }
}
