import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductHome } from './ProductHome'
import { AutomationsScreen, filterAutomationList } from './AutomationsScreen'
import type { PublishedAutomation } from '../../backend/packages/contracts/src/sales'
import { AutomationSelectionModal, filterAutomationOptions } from './AutomationSelectionModal'
import { AutomationEditor } from './AutomationEditor'

describe('Narrial automations screen', () => {
  const item: PublishedAutomation = {
    type: 'INCOMING_MESSAGE', mediaId: null,
    id: 'id1', name: 'Welcome flow', status: 'live', trigger: { mode: 'contains', keywords: ['hello'] },
    publishedAt: '2026-12-25T12:00:00Z', hits: 8, replies: 10, clicks: 0, clickRate: null, dailyHits: [0, 0, 0, 0, 0, 2, 6],
  }

  it('distinguishes loading, failures and a successful empty response', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="automations" />)

    expect(markup).toContain('<h1>Automations</h1>')
    expect(markup).toContain('Search name or keyword')
    expect(markup).toContain('Loading automations')
    expect(markup).not.toContain('>Draft')
    expect(markup).toContain('>Filter</button>')
    expect(markup).not.toContain('No published automations yet')
    const empty = renderToStaticMarkup(<AutomationsScreen onCreateAutomation={() => {}} />)
    expect(empty).toContain('No published automations yet')
    expect(empty).toContain('New automation')
    expect(empty).not.toContain('Instagram sales assistant')
    const error = renderToStaticMarkup(<AutomationsScreen error="Offline" onRetry={() => {}} />)
    expect(error).toContain('Try again')
    expect(error).not.toContain('No published automations yet')
  })

  it('filters automations by status and searchable metadata', () => {
    const automations: PublishedAutomation[] = [
      item,
      { ...item, id: 'a2', name: 'Sizing helper', trigger: { mode: 'exact', keywords: ['Sandal'] }, status: 'paused' },
    ]

    expect(filterAutomationList(automations, 'live', '')).toHaveLength(1)
    expect(filterAutomationList(automations, 'all', 'sandal')).toEqual([automations[1]])
    expect(filterAutomationList(automations, 'paused', 'hello')).toEqual([])
  })

  it('identifies published story rules and their delivery status', () => {
    const story: PublishedAutomation = { ...item, type: 'STORY_REPLY', name: 'Offers', mediaId: '123', chatDelivery: 'waiting' }
    const markup = renderToStaticMarkup(<AutomationsScreen items={[story]} onEdit={() => {}} />)
    expect(markup).toContain('Story 123')
    expect(markup).toContain('Waiting for a matching story reply')
    expect(markup).toContain('Edit Offers')
    expect(filterAutomationList([story], 'live', 'story')).toEqual([story])
    expect(renderToStaticMarkup(<AutomationsScreen items={[{ ...story, mediaId: null }]} />)).toContain('Any story')
  })

  it('renders published names, recorded hits and no invented rate or trend', () => {
    const markup = renderToStaticMarkup(<AutomationsScreen items={[item]} onToggle={() => {}} onEdit={() => {}} onDelete={() => {}} />)
    expect(markup).toContain('Pause Welcome flow')
    expect(markup).toContain('Edit Welcome flow')
    expect(markup).toContain('aria-label="Delete Welcome flow" aria-haspopup="dialog"')
    expect(markup).toContain('Daily hits, oldest first: 0, 0, 0, 0, 0, 2, 6')
    expect(markup).toContain('No tracked messages')
    expect(markup).not.toContain('0.0%')
    const idle = renderToStaticMarkup(<AutomationsScreen items={[{ ...item, hits: 0, dailyHits: Array(7).fill(0) }]} />)
    expect(idle).not.toContain('automation-trend')
    expect(idle).not.toContain('Delete Welcome flow')
  })

  it('distinguishes waiting for a comment from a reply that failed', () => {
    const rule = { ...item, type: 'COMMENT_TO_DM' as const }
    const markup = renderToStaticMarkup(<AutomationsScreen items={[
      { ...rule, id: 'first', commentDelivery: 'waiting' },
      { ...rule, id: 'second', commentDelivery: 'failed' },
    ]} />)
    expect(markup).toContain('Waiting for a new comment')
    expect(markup).toContain('Reply failed')
  })

  it('shows the latest DM delivery result independently of publication', () => {
    const markup = renderToStaticMarkup(<AutomationsScreen items={[
      { ...item, id: 'first', chatDelivery: 'waiting' },
      { ...item, id: 'second', chatDelivery: 'queued' },
      { ...item, id: 'third', chatDelivery: 'sent' },
    ]} />)
    expect(markup).toContain('Waiting for a matching Instagram DM')
    expect(markup).toContain('Reply queued')
    expect(markup).toContain('Latest reply accepted by Instagram')
  })

  it('filters new automation options by category', () => {
    expect(filterAutomationOptions('popular')).toHaveLength(4)
    expect(filterAutomationOptions('all')).toHaveLength(4)
    expect(filterAutomationOptions('ai').map(item => item.id)).toEqual(['flow'])
    expect(filterAutomationOptions('templates').map(item => item.id)).toEqual(['comments', 'stories', 'messages'])
  })

  it('renders an accessible, data-driven automation selector', () => {
    const markup = renderToStaticMarkup(<AutomationSelectionModal onClose={() => {}} />)

    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-label="Automation categories"')
    expect(markup).not.toContain('type="search"')
    expect(markup).not.toContain('Not sure where to start?')
    expect(markup).toContain('Post &amp; Reel Comments')
    expect(markup).toContain('Story Replies')
    expect(markup).toContain('Incoming Messages')
    expect(markup).toContain('Visual Flow Builder')
  })

  it('renders the shared Story Reply editor with story and DM previews and no public reply card', () => {
    const api = { get: async <T,>() => [] as T, post: async <T,>() => undefined as T }
    const markup = renderToStaticMarkup(<AutomationEditor type="STORY_REPLY"
      workspace={{ id: 'workspace', name: 'Narrial', role: 'OWNER' }}
      connection={null} api={api} onBack={() => {}} />)

    expect(markup).toContain('Instagram Story Replies')
    expect(markup).toContain('No story selected')
    expect(markup).toContain('Any story reply')
    expect(markup).toContain('builder-tab-dm')
    expect(markup).not.toContain('Public reply to comments')
    expect(markup).not.toContain('Next published')
  })
})
