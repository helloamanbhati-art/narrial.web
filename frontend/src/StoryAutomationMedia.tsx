import { useEffect, useState } from 'react'
import { Check, CircleAlert, Heart, Image as ImageIcon, Send } from 'lucide-react'
import type { SalesApi } from './sales-api'

export type ActiveStory = {
  id: string
  mediaType: 'IMAGE' | 'VIDEO'
  mediaUrl: string | null
  thumbnailUrl: string | null
  expiresAt: string | null
}

type StoryPage = { accountId: string; items: ActiveStory[]; nextCursor: string | null }
type StoryResult = { query: object; items: ActiveStory[]; nextCursor: string | null; error?: string }

export function useActiveStories(api: SalesApi, accountId: string | null, enabled: boolean) {
  const [query, setQuery] = useState<{ after?: string }>({})
  const [result, setResult] = useState<StoryResult & { accountId: string }>()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!accountId || !enabled) return
    let current = true
    const path = query.after ? `media?kind=stories&after=${encodeURIComponent(query.after)}` : 'media?kind=stories'
    void api.get<StoryPage>(path).then(page => {
      if (page.accountId !== accountId) throw new Error('The connected Instagram account changed. Reload the editor to continue.')
      if (!current) return
      setNow(Date.now())
      setResult(previous => {
        const items = previous?.accountId === accountId && query.after ? previous.items : []
        const unique = new Map([...items, ...page.items].map(item => [item.id, item]))
        return { query, accountId, items: [...unique.values()], nextCursor: page.nextCursor }
      })
    }).catch(reason => {
      if (!current) return
      setResult(previous => ({
        query,
        accountId,
        items: query.after && previous?.accountId === accountId ? previous.items : [],
        nextCursor: null,
        error: reason instanceof Error ? reason.message : 'Instagram could not load stories.',
      }))
    })
    return () => { current = false }
  }, [accountId, api, enabled, query])

  const matching = enabled && result?.accountId === accountId ? result : undefined
  const items = matching?.items.filter(item => !item.expiresAt || Date.parse(item.expiresAt) > now) ?? []
  const nextExpiry = items.reduce((first, item) => Math.min(first, item.expiresAt ? Date.parse(item.expiresAt) : Infinity), Infinity)
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(60_000, Math.max(0, nextExpiry - now)))
    return () => window.clearTimeout(timer)
  }, [nextExpiry, now])

  return {
    items,
    now,
    loading: Boolean(enabled && accountId && matching?.query !== query),
    error: matching?.query === query ? matching.error : undefined,
    nextCursor: matching?.query === query ? matching.nextCursor : null,
    refresh: () => setQuery({}),
    retry: () => setQuery(value => ({ ...value })),
    loadMore: () => { if (matching?.nextCursor) setQuery({ after: matching.nextCursor }) },
  }
}

function StoryArtwork({ story, preview = false }: { story: ActiveStory; preview?: boolean }) {
  const url = preview ? story.mediaUrl ?? story.thumbnailUrl : story.thumbnailUrl
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (!url || url === failedUrl) return <ImageIcon aria-label="Story media unavailable" />
  if (preview && story.mediaType === 'VIDEO' && story.mediaUrl) {
    return <video src={url} poster={story.thumbnailUrl ?? undefined} controls muted playsInline preload="metadata" aria-label="Selected Instagram story video" onError={() => setFailedUrl(url)} />
  }
  return <img src={url} alt="" loading={preview ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
}

export function StoryGallery({ stories, message, loadingConnection, selectedId, onSelect }: {
  stories: ReturnType<typeof useActiveStories>
  message?: string
  loadingConnection: boolean
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  if (message) return <p className="builder-inline-state is-error" role="status"><CircleAlert />{message}</p>
  const loading = loadingConnection || stories.loading
  return <div className="builder-story-gallery">
    {stories.error && <div className="builder-inline-state is-error" role="alert">
      <CircleAlert /><span>{stories.error}</span><button type="button" onClick={stories.retry}>Try again</button>
    </div>}
    {loading && !stories.items.length && <div className="builder-media-skeleton is-story" role="status" aria-label="Loading Instagram stories"><i /><i /><i /></div>}
    {!loading && !stories.error && !stories.items.length && !stories.nextCursor && <div className="builder-story-empty" role="status">
      <ImageIcon /><strong>No active stories</strong><small>Publish an Instagram story and refresh to select it.</small>
    </div>}
    {!!stories.items.length && <div className="builder-media-gallery" aria-label="Active Instagram stories">
      {stories.items.map((story, index) => {
        const remaining = story.expiresAt ? Math.ceil((Date.parse(story.expiresAt) - stories.now) / 60_000) : null
        const format = story.mediaType === 'VIDEO' ? 'Video' : 'Image'
        return <button key={story.id} className={`builder-media-card builder-story-card${story.id === selectedId ? ' is-selected' : ''}`}
          type="button" aria-label={`Story ${index + 1}, ${format.toLowerCase()}`} aria-pressed={story.id === selectedId} onClick={() => onSelect(story.id)}>
          <span className="builder-media-placeholder"><StoryArtwork story={story} /><b>{format}</b>{story.id === selectedId && <i><Check /></i>}</span>
          {remaining !== null && <small>~{remaining >= 60 ? `${Math.ceil(remaining / 60)}h` : `${remaining}m`} left</small>}
        </button>
      })}
    </div>}
    {!loading && selectedId && !stories.items.some(item => item.id === selectedId) && !stories.error && <p className="builder-support-note" role="status">
      <CircleAlert />{stories.nextCursor ? 'The saved story is not on the loaded pages. Load more or select another story.' : 'The saved story has expired or is unavailable. Select another story to continue.'}
    </p>}
    <div className="builder-message-actions">
      <button type="button" disabled={loading} onClick={stories.refresh}>Refresh stories</button>
      {(stories.nextCursor || (loading && !!stories.items.length)) && <button type="button" disabled={loading} onClick={stories.loadMore}>{loading ? 'Loading…' : 'Load more stories'}</button>}
    </div>
  </div>
}

export function StoryPreview({ story, anyStory, unavailable, account, avatar, onTestReply }: {
  story?: ActiveStory
  anyStory: boolean
  unavailable: boolean
  account: string
  avatar: string
  onTestReply: () => void
}) {
  return <div className="builder-story-preview">
    {story && <div className="builder-story-art"><StoryArtwork key={story.id} story={story} preview /></div>}
    <div className="builder-story-identity"><div className="builder-story-progress" aria-hidden="true" />
      <div><img src={avatar} alt="" referrerPolicy="no-referrer" /><strong>{account}</strong></div>
    </div>
    {!story && <div className="builder-preview-empty">
      <ImageIcon /><strong>{anyStory ? 'Any story' : unavailable ? 'Story unavailable' : 'No story selected'}</strong>
      <p>{anyStory ? 'This trigger applies to eligible replies to any story.' : 'Select a story to preview your automation.'}</p>
    </div>}
    <div className="builder-story-controls">
      <button type="button" onClick={onTestReply}>Test a story reply <Send /></button><Heart aria-hidden="true" />
    </div>
  </div>
}
