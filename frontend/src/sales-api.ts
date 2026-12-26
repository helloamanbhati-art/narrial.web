import { authenticatedRequest, type Workspace } from './instagram-connection'

export function salesApi(workspace: Workspace, token: () => Promise<string | null>) {
  const base = `/api/workspaces/${workspace.id}/sales/`
  return {
    get: <T,>(path: string) => authenticatedRequest<T>(base + path, token),
    post: <T,>(path: string, payload: unknown) => authenticatedRequest<T>(base + path, token, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }),
  }
}
export type SalesApi = ReturnType<typeof salesApi>
