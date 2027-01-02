import { useEffect, useState } from 'react'
import { CircleDashed, Clapperboard, Grid2X2, Image as ImageIcon, Images, MessageCircleMore, Play } from 'lucide-react'
import type { PublishedAutomation } from '../../backend/packages/contracts/src/sales'
import type { InstagramMedia } from './AutomationEditor'
import type { SalesApi } from './sales-api'

export type MediaCover = Pick<InstagramMedia, 'id' | 'mediaType' | 'previewUrl'>

export function useAutomationCovers(api: SalesApi | null, accountId: string | null, items: PublishedAutomation[] = []) {
  const comments = items.filter(item => item.type === 'COMMENT_TO_DM')
  const needsMedia = Boolean(accountId) && comments.length > 0
  const ids = [...new Set(comments.map(item => item.mediaId).filter((id): id is string => Boolean(id)))].join(',')
  const [result, setResult] = useState<{ api: SalesApi; accountId: string | null; ids: string; covers: MediaCover[] }>()
  useEffect(() => {
    if (!api || !needsMedia) return
    const controller = new AbortController()
    const { signal } = controller
    async function load(client: SalesApi) {
      let covers: MediaCover[] = []
      try { covers = await client.get<MediaCover[]>('media', signal) } catch { /* Keep unavailable covers as icons. */ }
      if (signal.aborted) return
      setResult({ api: client, accountId, ids, covers })
      const missing = ids.split(',').filter(id => id && !covers.some(post => post.id === id))
      for (const id of missing) {
        if (signal.aborted) return
        try {
          const cover = await client.get<MediaCover>(`media?kind=cover&id=${encodeURIComponent(id)}`, signal)
          if (!signal.aborted && cover?.id === id) {
            covers = [...covers, cover]
            setResult({ api: client, accountId, ids, covers })
          }
        } catch { /* A missing or deleted post should not hide other rows. */ }
      }
    }
    void load(api)
    return () => controller.abort()
  }, [api, accountId, needsMedia, ids])
  return needsMedia && result?.api === api && result.accountId === accountId && result.ids === ids ? result.covers : []
}

function isReel(post: MediaCover) {
  return /video|reel/i.test(post.mediaType)
}

function CoverImage({ post, tile = false }: { post: MediaCover; tile?: boolean }) {
  const [failed, setFailed] = useState<string>()
  const reel = isReel(post)
  if (!post.previewUrl || failed === post.previewUrl) return reel ? <Clapperboard /> : <ImageIcon />
  return <>
    <img src={post.previewUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(post.previewUrl!)} />
    {!tile && reel && <Play className="automation-cover-play" fill="currentColor" />}
  </>
}

export function AutomationCover({ item, media = [] }: { item: PublishedAutomation; media?: MediaCover[] }) {
  if (item.type === 'STORY_REPLY') {
    return <span className="automation-avatar is-story" role="img" aria-label={item.mediaId ? 'Selected story' : 'Any story'}><CircleDashed /></span>
  }
  if (item.type === 'INCOMING_MESSAGE') {
    return <span className="automation-avatar is-message" role="img" aria-label="Incoming message"><MessageCircleMore /></span>
  }
  if (!item.mediaId) {
    const tiles = media.filter(post => post.previewUrl).slice(0, 4)
    return <span className="automation-avatar is-collection" role="img" aria-label="All posts and Reels">
      {tiles.length ? [0, 1, 2, 3].map(index => <span key={index}>
        {tiles[index] ? <CoverImage post={tiles[index]} tile /> : index === 2 ? <Images /> : <Clapperboard />}
      </span>) : <Grid2X2 />}
    </span>
  }
  const post = media.find(entry => entry.id === item.mediaId)
  const label = post ? /reel/i.test(post.mediaType) ? 'Reel' : isReel(post) ? 'Video post' : 'Post' : 'Selected post or Reel'
  return <span className="automation-avatar" role="img" aria-label={label}>
    {post ? <CoverImage post={post} /> : <ImageIcon />}
  </span>
}
