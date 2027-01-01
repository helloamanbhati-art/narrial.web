import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ContactAvatar, ContactsScreen } from './ContactsScreen'
import { HistoryMessages } from './MessageHistory'
import { salesApi } from './sales-api'
import { contactsCsv, filterContacts, prepareContacts } from './contacts'
import { ProductHome } from './ProductHome'

const customer = {
  id: 'one', conversationId: 'thread-one', instagramId: '17841400000000001', username: 'customer', comments: 2, directMessages: 0, linkOpens: 4,
  firstSeenAt: '2026-12-29T12:00:00Z', lastSeenAt: '2026-12-30T10:00:00Z', sourceKind: 'COMMENT' as const,
  mediaId: '12345', mediaType: 'REELS', caption: null, permalink: null, automationName: 'Welcome flow',
}
const reel = {
  id: '12345', caption: 'Winter sale', previewUrl: 'https://cdn.example.com/preview.jpg', mediaType: 'VIDEO',
  permalink: 'https://www.instagram.com/reel/abc/', publishedAt: null, products: [],
}

describe('contacts screen', () => {
  it('offers history by contact, even for comment-only contacts and missing handles', () => {
    const api = salesApi({ id: 'workspace', name: 'Shop', role: 'OWNER' }, async () => null)
    const items = [customer, { ...customer, id: 'two', username: null, instagramId: '456', conversationId: null }]
    const markup = renderToStaticMarkup(<ContactsScreen items={items} historyApi={api} />)
    expect(markup).toContain('Message history for @customer')
    expect(markup).toContain('Message history for 456')
    expect(markup.match(/Message history<\/button>/g)).toHaveLength(2)
    expect(markup).not.toContain('<dialog')
    expect(renderToStaticMarkup(<ContactsScreen items={items} />)).not.toContain('Message history')
  })

  it('shows received messages, manual replies and delivery outcomes', () => {
    const item = { id: 'a', body: 'Price?', occurred_at: customer.firstSeenAt, state: 'DONE', decision: null, deliveries: [] }
    const delivery = { delivery_type: 'PRIVATE_REPLY', delivery: 'SENT', outbound: 'It costs 200.', sent_at: customer.lastSeenAt,
      attempts: 1, provider_reply_id: null, error: null }
    const markup = renderToStaticMarkup(<HistoryMessages messages={[
      { ...item, kind: 'COMMENT', deliveries: [delivery, { ...delivery, delivery_type: 'PUBLIC_REPLY',
        outbound: 'Check your DMs', delivery: 'FAILED', sent_at: null }] },
      { ...item, id: 'b', kind: 'DM', body: 'Thank you!' },
      { ...item, id: 'c', kind: 'HUMAN', body: 'Any time!' },
    ]} />)
    for (const text of ['Comment', 'Price?', 'You · Direct message · sent', 'It costs 200.',
      'You · Public reply · failed', 'Check your DMs', 'Thank you!', 'Any time!']) expect(markup).toContain(text)
    expect(renderToStaticMarkup(<HistoryMessages messages={[]} />)).toContain('No messages saved')
  })

  it('renders a contact portrait with a private referrer policy and a fallback when unavailable', () => {
    const url = 'https://scontent.cdninstagram.com/portrait.jpg'
    const avatar = renderToStaticMarkup(<ContactAvatar username="customer" picture={url} />)
    expect(avatar).toContain(url)
    expect(avatar).toContain('no-referrer')
    expect(avatar).not.toContain('>C<')
    expect(renderToStaticMarkup(<ContactAvatar username="customer" picture={null} />)).toContain('>C<')
  })

  it('shows no demo records while loading the workspace', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="inbox" />)

    expect(markup).toContain('<h1>Contacts</h1>')
    expect(markup).toContain('Download CSV')
    expect(markup).toContain('Search contacts')
    expect(markup).toContain('Loading contacts')
    expect(markup).not.toContain('class="contact-row"')
    expect(markup).toContain('class="dash-workspace" aria-label="Narrial workspace"')
    expect(markup).toMatch(/<button class="is-active" type="button" aria-current="page">[^]*?<\/svg><span>Contacts<\/span><\/button>/)
  })

  it('links the actual matching reel and shows the automation and saved identity', () => {
    const markup = renderToStaticMarkup(<ContactsScreen items={[customer]} media={[{ ...reel, id: '999', caption: 'Unrelated' }, reel]} canExport />)
    for (const text of ['@customer', customer.instagramId, 'Welcome flow', 'Reel · Winter sale', reel.previewUrl,
      reel.permalink, 'Joined 29 Dec 2026']) expect(markup).toContain(text)
    expect(markup).not.toContain('Unrelated')
  })

  it('keeps the recorded source without previews and handles DMs without usernames', () => {
    const dm = { ...customer, id: 'two', username: null, mediaId: null, sourceKind: 'DM' as const, directMessages: 1 }
    const markup = renderToStaticMarkup(<ContactsScreen items={[customer, dm]} />)
    expect(markup).toContain('Reel · 12345')
    expect(markup).toContain('Instagram user')
    expect(markup).toContain('Direct message')
    expect(renderToStaticMarkup(<ContactsScreen items={[]} />)).toContain('No contacts yet')
    expect(renderToStaticMarkup(<ContactsScreen error="Connection failed" onRetry={() => {}} />)).toContain('Try again')
  })

  it('filters by real interactions, media and automation and exports the same data', () => {
    const items = prepareContacts([customer], [reel], new Date('2026-12-30T12:00:00Z'))
    expect(filterContacts(items, 'comments', 'winter')).toEqual(items)
    expect(filterContacts(items, 'messages', '')).toEqual([])
    expect(filterContacts(items, 'new', 'WELCOME')).toEqual(items)
    expect(filterContacts(items, 'all', '12345')).toEqual(items)
    const csv = contactsCsv([{ ...items[0], automationName: '=1+"a"' }])
    expect(csv).toContain(reel.permalink)
    expect(csv).toContain("'=1+\"\"a\"\"")
    expect(csv).toContain('"2","0","4"')
  })
})
