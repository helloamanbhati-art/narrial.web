import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductHome, filterAutomations } from './ProductHome'
import { AutomationSelectionModal, filterAutomationOptions } from './AutomationSelectionModal'

describe('Narrial automations screen', () => {
  it('renders the reference-style management toolbar and empty automation table', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="automations" />)

    expect(markup).toContain('<h1>Automations</h1>')
    expect(markup).toContain('Search name, keyword or post')
    expect(markup).toContain('New automation')
    expect(markup).toContain('>Draft <span>0</span>')
    expect(markup).toContain('>Filter</button>')
    expect(markup).toContain('Status · last modified')
    expect(markup).toContain('No automations yet')
    expect(markup).not.toContain('Untitled 04.12.26')
  })

  it('filters automations by status and searchable metadata', () => {
    const automations = [
      { id: 'a1', name: 'Welcome flow', keyword: 'hello', post: 'Winter launch', live: true },
      { id: 'a2', name: 'Sizing helper', keyword: 'size', post: 'Sandal guide', live: false },
    ]

    expect(filterAutomations(automations, 'live', '')).toHaveLength(1)
    expect(filterAutomations(automations, 'all', 'sandal')).toEqual([automations[1]])
    expect(filterAutomations(automations, 'paused', 'hello')).toEqual([])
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
})
