import { describe, expect, it, vi } from 'vitest'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { createInstagramStatusService } from './instagram-status.js'
import { encryptAccessToken } from './token-encryption.js'

const workspaceId = '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a'
const identity = { clerkUserId: 'owner' }
const avatar = 'https://scontent.cdninstagram.com/avatar.jpg'
const accessToken = 'test-system-user-token'

function setup() {
  const key = Buffer.alloc(32, 9)
  const status = {
    state: 'ACTIVE',
    externalAccountId: '17841400000000000',
    username: 'narrialai',
    grantedScopes: ['instagram_basic'],
    expiresAt: null,
    requiresReauthorization: false,
  }
  const encryptedToken = encryptAccessToken(accessToken, key)
  const store = { save: vi.fn(), disconnect: vi.fn(), get: vi.fn().mockResolvedValue({ status, encryptedToken }) }
  const authorizer = createWorkspaceAuthorizer({
    async findAccess(requestedWorkspaceId, clerkUserId) {
      return requestedWorkspaceId === workspaceId && clerkUserId === identity.clerkUserId
        ? { workspaceId, clerkUserId, role: 'OWNER' } : null
    },
  })
  const getProfilePictureUrl = vi.fn().mockResolvedValue(avatar)
  const businessProfile = {
    username: 'narrialai', name: 'Narrial AI', biography: 'AI for customer conversations.', website: 'https://narrial.in/',
    profilePictureUrl: avatar, followersCount: 12400, followsCount: 81, mediaCount: 220, recentMedia: [],
    analyzedAt: '2026-12-25T00:00:00.000Z',
  }
  const getBusinessProfile = vi.fn().mockResolvedValue(businessProfile)
  const service = createInstagramStatusService(authorizer, store, key, getProfilePictureUrl, getBusinessProfile)
  return { service, status, encryptedToken, store, getProfilePictureUrl, getBusinessProfile, businessProfile }
}

describe('Instagram connection status with a profile picture', () => {
  it('uses the saved token for an existing connection and returns only public status and the picture', async () => {
    const { service, status, store, getProfilePictureUrl } = setup()
    await expect(service.get(identity, workspaceId)).resolves.toEqual({ ...status, profilePictureUrl: avatar })
    expect(store.get).toHaveBeenCalledWith(workspaceId)
    expect(getProfilePictureUrl).toHaveBeenCalledWith(status.externalAccountId, accessToken)
  })

  it('keeps reporting an active connection if Meta cannot load the picture', async () => {
    const { service, status, getProfilePictureUrl } = setup()
    getProfilePictureUrl.mockRejectedValue(new Error('Meta is unavailable'))
    await expect(service.get(identity, workspaceId)).resolves.toEqual({ ...status, profilePictureUrl: null })
  })

  it('does not use a stored token for an expired or unauthorized connection', async () => {
    const { service, status, encryptedToken, store, getProfilePictureUrl } = setup()
    const expired = { ...status, requiresReauthorization: true }
    store.get.mockResolvedValueOnce({ status: expired, encryptedToken })

    await expect(service.get(identity, 'other-workspace')).rejects.toMatchObject({ code: 'WORKSPACE_ACCESS_DENIED' })
    expect(store.get).not.toHaveBeenCalled()
    await expect(service.get(identity, workspaceId)).resolves.toEqual({ ...expired, profilePictureUrl: null })
    expect(getProfilePictureUrl).not.toHaveBeenCalled()
  })

  it('builds the account profile server-side with the encrypted connection token', async () => {
    const { service, status, getBusinessProfile, businessProfile } = setup()

    const { recentMedia, ...publicProfile } = businessProfile
    await expect(service.profile(identity, workspaceId)).resolves.toEqual({ ...publicProfile, contentSampleSize: recentMedia.length })
    expect(getBusinessProfile).toHaveBeenCalledWith(status.externalAccountId, accessToken)
  })

  it('requires a healthy active connection before building a profile', async () => {
    const { service, status, encryptedToken, store, getBusinessProfile } = setup()
    store.get.mockResolvedValueOnce({ status: { ...status, requiresReauthorization: true }, encryptedToken })

    await expect(service.profile(identity, workspaceId)).rejects.toMatchObject({
      code: 'INSTAGRAM_PROFILE_UNAVAILABLE', status: 409,
    })
    expect(getBusinessProfile).not.toHaveBeenCalled()
  })
})
