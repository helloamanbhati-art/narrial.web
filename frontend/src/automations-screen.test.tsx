import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductHome, filterAutomations } from './ProductHome'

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
})
