import { Pencil } from 'lucide-react'
import { loadAutomationDraft } from './automation-draft'
import type { SalesApi } from './sales-api'

export function StoryDraftRow({ workspaceId, accountId, onEdit }: {
  workspaceId: string; accountId: string; api: SalesApi; onEdit: () => void
}) {
  const draft = loadAutomationDraft(workspaceId, 'STORY_REPLY')
  if (draft.accountId !== accountId || draft.status !== 'draft') return null
  return <article className="automation-identity">
    <button type="button" className="automation-more" aria-label="Edit story draft" onClick={onEdit}><Pencil /></button>
    <span><strong>{draft.name}</strong><small>Story reply · Draft</small></span>
  </article>
}
