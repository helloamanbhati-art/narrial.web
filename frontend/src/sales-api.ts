import type { WebsiteConnection } from '../../backend/packages/contracts/src/sales'
import { ApiRequestError, authenticatedRequest, type Workspace } from './instagram-connection'

export function salesApi(workspace: Workspace, token: () => Promise<string | null>) {
  const base = `/api/workspaces/${workspace.id}/sales/`
  return {
    get: <T,>(path: string, signal?: AbortSignal) => authenticatedRequest<T>(base + path, token, { signal }),
    post: <T,>(path: string, payload: unknown) => authenticatedRequest<T>(base + path, token, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }),
  }
}
export type SalesApi = ReturnType<typeof salesApi>

export async function getWebsiteStatus(api: SalesApi, signal?: AbortSignal) {
  try {
    return await api.get<WebsiteConnection | null>('website', signal)
  } catch (error) {
    // Older API releases support catalog imports but have no persistent website route.
    if (error instanceof ApiRequestError && error.status === 404 && error.code === 'NOT_FOUND') return 'unavailable' as const
    throw error
  }
}
