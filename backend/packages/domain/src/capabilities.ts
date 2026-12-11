import type { WorkspaceRole } from '@narrial/contracts'

export const workspaceCapabilities = [
  'WORKSPACE_READ',
  'CONNECTION_READ',
  'KNOWLEDGE_READ',
  'POLICY_READ',
  'INBOX_READ',
  'METRICS_READ',
  'AUDIT_READ',
  'DRAFT_CREATE',
  'DRAFT_EDIT',
  'DRAFT_APPROVE',
  'DRAFT_REJECT',
  'DELIVERY_RETRY',
  'THREAD_MANAGE',
  'THREAD_AUTOMATION_PAUSE',
  'WORKSPACE_MANAGE',
  'MEMBER_MANAGE',
  'CONNECTION_MANAGE',
  'KNOWLEDGE_MANAGE',
  'POLICY_MANAGE',
  'AUTOMATION_MANAGE',
  'RETENTION_MANAGE',
  'DATA_EXPORT',
  'DATA_DELETE',
] as const

export type WorkspaceCapability = typeof workspaceCapabilities[number]

const viewerCapabilities = [
  'WORKSPACE_READ',
  'CONNECTION_READ',
  'KNOWLEDGE_READ',
  'POLICY_READ',
  'INBOX_READ',
  'METRICS_READ',
  'AUDIT_READ',
] as const satisfies readonly WorkspaceCapability[]

const operatorCapabilities = [
  ...viewerCapabilities,
  'DRAFT_CREATE',
  'DRAFT_EDIT',
  'DRAFT_APPROVE',
  'DRAFT_REJECT',
  'DELIVERY_RETRY',
  'THREAD_MANAGE',
  'THREAD_AUTOMATION_PAUSE',
] as const satisfies readonly WorkspaceCapability[]

const roleCapabilities: Readonly<Record<WorkspaceRole, readonly WorkspaceCapability[]>> = {
  VIEWER: viewerCapabilities,
  OPERATOR: operatorCapabilities,
  OWNER: [
    ...operatorCapabilities,
    'WORKSPACE_MANAGE',
    'MEMBER_MANAGE',
    'CONNECTION_MANAGE',
    'KNOWLEDGE_MANAGE',
    'POLICY_MANAGE',
    'AUTOMATION_MANAGE',
    'RETENTION_MANAGE',
    'DATA_EXPORT',
    'DATA_DELETE',
  ],
}

export function capabilitiesForRole(role: WorkspaceRole): readonly WorkspaceCapability[] {
  return roleCapabilities[role]
}

export function hasCapability(role: WorkspaceRole, capability: WorkspaceCapability): boolean {
  return roleCapabilities[role].includes(capability)
}
