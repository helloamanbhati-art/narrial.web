import { useState } from 'react'
import { CircleDashed, Image as ImageIcon, Pencil, Play } from 'lucide-react'
import { readSavedStoryDraft } from './automation-draft'
import { useActiveStories } from './StoryAutomationMedia'
import type { SalesApi } from './sales-api'

export function StoryDraftRow({ workspaceId, api, accountId, onEdit }: {
  workspaceId: string; api: SalesApi; accountId: string; onEdit: () => void
}) {
  const draft = readSavedStoryDraft(workspaceId, accountId)
  const specific = draft?.mediaSelectionMode === 'specific'
  const stories = useActiveStories(api, accountId, Boolean(specific && draft?.selectedMediaId))
  const story = specific ? stories.items.find(item => item.id === draft?.selectedMediaId) : undefined
  const url = story?.thumbnailUrl ?? null
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (!draft) return null
  return <section className="automation-story-draft" aria-label="Local story draft">
    <div className="automation-identity">
      <span className="automation-avatar is-story" role="img" aria-label={specific ? 'Selected story' : 'Any story'}>
        {url && url !== failedUrl ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
          : specific ? <ImageIcon /> : <CircleDashed />}
        {url && url !== failedUrl && story?.mediaType === 'VIDEO' && <Play className="automation-cover-play" fill="currentColor" />}
      </span>
      <span><strong>{draft.name || 'Story reply automation'}</strong>
        <small>Story reply - Draft on this device, not live</small>
        {specific && !story && !stories.loading && <small>Story preview unavailable or expired</small>}
      </span>
    </div>
    <button type="button" className="automation-more" aria-label="Edit story draft" onClick={onEdit}><Pencil /></button>
  </section>
}
