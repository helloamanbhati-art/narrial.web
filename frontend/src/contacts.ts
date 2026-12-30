import type { InstagramContact } from '../../backend/packages/contracts/src/sales'
import type { InstagramMedia } from './AutomationEditor'

export type ContactFilter = 'all' | 'comments' | 'messages' | 'new'
export type Contact = ReturnType<typeof prepareContacts>[number]

export function prepareContacts(items: InstagramContact[], media: InstagramMedia[] = [], now = new Date()) {
  const byId = new Map(media.map(item => [item.id, item]))
  const monday = new Date(now)
  monday.setDate(now.getDate() - (now.getDay() + 6) % 7)
  monday.setHours(0, 0, 0, 0)
  return items.map(item => {
    const post = item.mediaId ? byId.get(item.mediaId) : undefined
    const permalink = post?.permalink ?? item.permalink
    const caption = post?.caption?.trim() || item.caption?.trim()
    const reel = /^REELS?$/i.test(item.mediaType ?? '') || /\/reels?\//i.test(permalink ?? '')
      || /^REELS?$/i.test(post?.mediaType ?? '')
    const source = item.mediaId ? `${reel ? 'Reel' : 'Post'} · ${caption || item.mediaId}`
      : item.sourceKind === 'DM' ? 'Direct message' : item.sourceKind === 'COMMENT' ? 'Comment' : 'Source unavailable'
    return {
      ...item, handle: item.username ? `@${item.username}` : 'Instagram user',
      source, permalink, previewUrl: post?.previewUrl, newThisWeek: Date.parse(item.firstSeenAt) >= +monday,
    }
  })
}

export function filterContacts(items: Contact[], filter: ContactFilter, query: string) {
  const normalized = query.trim().toLowerCase()
  return items.filter(contact => {
    const matchesFilter = filter === 'all'
      || (filter === 'comments' && contact.comments > 0)
      || (filter === 'messages' && contact.directMessages > 0)
      || (filter === 'new' && contact.newThisWeek)
    return matchesFilter && (!normalized || [contact.handle, contact.instagramId, contact.source,
      contact.mediaId, contact.permalink, contact.automationName].some(value => value?.toLowerCase().includes(normalized)))
  })
}

export function contactsCsv(contacts: Contact[]) {
  const heading = ['Contact', 'Instagram ID', 'Came from', 'Media ID', 'Instagram URL', 'Automation',
    'Last interacted', 'Joined', 'Comments', 'DMs', 'Link opens']
  const rows = contacts.map(c => [c.username, c.instagramId, c.source, c.mediaId, c.permalink,
    c.automationName, c.lastSeenAt, c.firstSeenAt, c.comments, c.directMessages, c.linkOpens])
  return [heading, ...rows].map(row => row.map(value => {
    const text = String(value ?? '')
    const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text
    return `"${safe.replaceAll('"', '""')}"`
  }).join(',')).join('\r\n')
}
