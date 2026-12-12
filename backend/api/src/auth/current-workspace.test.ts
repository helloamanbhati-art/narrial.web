import { describe, expect, it } from 'vitest'
import { createCurrentWorkspaceService } from './current-workspace.js'

describe('current workspace discovery', () => {
  it('returns the workspace selected by the server-side store', async () => {
    const service = createCurrentWorkspaceService({
      async findForUser(clerkUserId) {
        expect(clerkUserId).toBe('user_123')
        return { id: 'workspace-id', name: 'Narrial workspace', role: 'OWNER' }
      }, async createForUser() { throw new Error('not expected') },
    })

    await expect(service.get({ clerkUserId: 'user_123' })).resolves.toEqual({
      id: 'workspace-id', name: 'Narrial workspace', role: 'OWNER',
    })
  })

  it('rejects unauthenticated discovery', async () => {
    const service = createCurrentWorkspaceService({ async findForUser() { return null }, async createForUser() { throw new Error('not expected') } })
    await expect(service.get(null)).rejects.toMatchObject({ code: 'UNAUTHENTICATED', status: 401 })
  })

  it('creates a first workspace when an authenticated user has none', async () => {
    const service = createCurrentWorkspaceService({
      async findForUser() { return null },
      async createForUser(clerkUserId) { return { id: 'new-workspace', name: `${clerkUserId} workspace`, role: 'OWNER' } },
    })
    await expect(service.bootstrap({ clerkUserId: 'user_123' })).resolves.toMatchObject({ id: 'new-workspace', role: 'OWNER' })
  })
})
