import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AutomationCover } from './AutomationCover'
import { createAutomationDraft, persistAutomationDraft, readSavedStoryDraft } from './automation-draft'
import type { PublishedAutomation } from '../../backend/packages/contracts/src/sales'

const base: PublishedAutomation = {
  type: 'COMMENT_TO_DM', mediaId: '1', id: 'auto', name: 'Reply', status: 'live',
  trigger: { mode: 'contains', keywords: ['price'] }, publishedAt: '2026-12-25T12:00:00Z',
  hits: 0, replies: 0, clicks: 0, clickRate: null, dailyHits: Array(7).fill(0),
}
const media = [
  { id: '1', mediaType: 'IMAGE', previewUrl: 'https://scontent.cdninstagram.com/post.jpg' },
  { id: '2', mediaType: 'REEL', previewUrl: 'https://scontent.cdninstagram.com/reel.jpg' },
]
afterEach(() => vi.unstubAllGlobals())
describe('Automation media covers', () => {
  it('uses the exact selected post and never a different post', () => {
    const html = renderToStaticMarkup(<AutomationCover item={base} media={media} />)
    expect(html).toContain('post.jpg')
    expect(html).not.toContain('reel.jpg')
    expect(html).toContain('aria-label="Post"')
    const missing = renderToStaticMarkup(<AutomationCover item={{ ...base, mediaId: '3' }} media={media} />)
    expect(missing).not.toContain('post.jpg')
    expect(missing).not.toContain('<img')
  })
  it('renders reel thumbnails, collection tiles, and a message icon', () => {
    const reel = renderToStaticMarkup(<AutomationCover item={{ ...base, mediaId: '2' }} media={media} />)
    expect(reel).toContain('aria-label="Reel"')
    expect(reel).toContain('automation-cover-play')
    const all = renderToStaticMarkup(<AutomationCover item={{ ...base, mediaId: null }} media={media} />)
    expect(all).toContain('All posts and Reels')
    expect(all).toContain('post.jpg')
    expect(all).toContain('reel.jpg')
    const dm = renderToStaticMarkup(<AutomationCover item={{ ...base, type: 'INCOMING_MESSAGE', mediaId: null }} media={media} />)
    expect(dm).toContain('aria-label="Incoming message"')
    expect(dm).not.toContain('<img')
  })
  it('does not invent stock story drafts and never displays drafts from another account or workspace', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } })
    expect(readSavedStoryDraft('workspace', 'account')).toBeNull()
    persistAutomationDraft('workspace', { ...createAutomationDraft('workspace', 'STORY_REPLY'), accountId: 'account', selectedMediaId: 'story-1' })
    expect(readSavedStoryDraft('workspace', 'account')?.selectedMediaId).toBe('story-1')
    expect(readSavedStoryDraft('workspace', 'other')).toBeNull()
    expect(readSavedStoryDraft('other', 'account')).toBeNull()
  })
})
