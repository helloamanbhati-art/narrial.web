import { useEffect, useState } from 'react'
import { Clapperboard, Grid2X2, Image as ImageIcon, Images, MessageCircleMore, Play } from 'lucide-react'
import type { PublishedAutomation } from '../../backend/packages/contracts/src/sales'
import type { InstagramMedia } from './AutomationEditor'
import type { SalesApi } from './sales-api'
import { useSalesRead } from './use-sales-read'

export type MediaCover = Pick<InstagramMedia, 'id' | 'mediaType' | 'previewUrl'>

export function useAutomationCovers(api: SalesApi | null, items: PublishedAutomation[] = []) {
  const comments = items.filter(item => item.type === 'COMMENT_TO_DM')
  const { data: recent } = useSalesRead<MediaCover[]>(api, comments.length ? 'media' : null, 0)
  const [older, setOlder] = useState<MediaCover[]>([])
  // The gallery only includes the latest 25 posts. Look up older selections once per ID.
  const missing = recent && [...new Set(comments.map(item => item.mediaId)
    .filter(id => id && !recent.some(post => post.id === id)))].join(',')
  useEffect(() => {
    setOlder([])
    if (!api || !missing) return
    const controller = new AbortController()
    const { signal } = controller
    async function load(client: SalesApi, ids: string[]) {
      for (const id of ids) {
        if (signal.aborted) return
        try {
          const cover = await client.get<MediaCover>(`media?kind=cover&id=${encodeURIComponent(id)}`, signal)
          if (!signal.aborted && cover.id === id) setOlder(previous => [...previous, cover])
        } catch { /* An unavailable post should not hide the rest of the list. */ }
      }
    }
    void load(api, missing.split(','))
    return () => controller.abort()
  }, [api, missing])
  return recent ? [...recent, ...older] : []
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
  const label = post ? isReel(post) ? 'Reel' : 'Post' : 'Selected post or Reel'
  return <span className="automation-avatar" role="img" aria-label={label}>
    {post ? <CoverImage post={post} /> : <ImageIcon />}
  </span>
}
