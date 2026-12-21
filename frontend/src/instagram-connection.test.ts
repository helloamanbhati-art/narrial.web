import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCurrentWorkspace, startInstagramConnection } from './instagram-connection'

afterEach(() => vi.unstubAllGlobals())

describe('Instagram connection API client', () => {
  it('uses a Clerk bearer token to discover the current workspace', async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify({
      data: { id: 'workspace-1', name: 'Narrial', role: 'OWNER' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetcher)

    await expect(getCurrentWorkspace(async () => 'session-token')).resolves.toMatchObject({ id: 'workspace-1' })
    expect(fetcher).toHaveBeenCalledWith('http://localhost:3001/api/workspaces/current', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer session-token' }),
    }))
  })

  it('accepts the exact Meta Business Login authorization endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      data: { authorizationUrl: 'https://www.facebook.com/dialog/oauth?client_id=123&state=secure-state' },
    }), { status: 201, headers: { 'Content-Type': 'application/json' } })))

    await expect(startInstagramConnection('workspace-1', async () => 'session-token'))
      .resolves.toBe('https://www.facebook.com/dialog/oauth?client_id=123&state=secure-state')
  })

  it('rejects an authorization address outside the exact Meta endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      data: { authorizationUrl: 'https://attacker.example/oauth' },
    }), { status: 201, headers: { 'Content-Type': 'application/json' } })))

    await expect(startInstagramConnection('workspace-1', async () => 'session-token'))
      .rejects.toThrow('invalid Instagram authorization address')
  })
})
