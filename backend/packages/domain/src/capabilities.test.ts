import { describe, expect, it } from 'vitest'
import { capabilitiesForRole, hasCapability } from './capabilities.js'

describe('workspace capabilities', () => {
  it('keeps viewers read-only', () => {
    expect(capabilitiesForRole('VIEWER')).toEqual([
      'WORKSPACE_READ',
      'CONNECTION_READ',
      'KNOWLEDGE_READ',
      'POLICY_READ',
      'INBOX_READ',
      'METRICS_READ',
      'AUDIT_READ',
    ])
    expect(hasCapability('VIEWER', 'DRAFT_APPROVE')).toBe(false)
    expect(hasCapability('VIEWER', 'WORKSPACE_MANAGE')).toBe(false)
  })

  it('allows operators to work the inbox without changing owner settings', () => {
    expect(hasCapability('OPERATOR', 'DRAFT_EDIT')).toBe(true)
    expect(hasCapability('OPERATOR', 'DRAFT_APPROVE')).toBe(true)
    expect(hasCapability('OPERATOR', 'DELIVERY_RETRY')).toBe(true)
    expect(hasCapability('OPERATOR', 'THREAD_MANAGE')).toBe(true)
    expect(hasCapability('OPERATOR', 'CONNECTION_MANAGE')).toBe(false)
    expect(hasCapability('OPERATOR', 'POLICY_MANAGE')).toBe(false)
    expect(hasCapability('OPERATOR', 'DATA_DELETE')).toBe(false)
  })

  it('reserves administrative capabilities for owners', () => {
    expect(hasCapability('OWNER', 'WORKSPACE_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'MEMBER_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'CONNECTION_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'KNOWLEDGE_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'POLICY_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'AUTOMATION_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'RETENTION_MANAGE')).toBe(true)
    expect(hasCapability('OWNER', 'DATA_EXPORT')).toBe(true)
    expect(hasCapability('OWNER', 'DATA_DELETE')).toBe(true)
  })
})
