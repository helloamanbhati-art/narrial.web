import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { filterContacts } from './ContactsScreen'
import { ProductHome } from './ProductHome'

describe('contacts screen', () => {
  it('renders the reference-style contacts workspace', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="inbox" />)

    expect(markup).toContain('<h1>Contacts</h1>')
    expect(markup).toContain('Download CSV')
    expect(markup).toContain('Search contacts')
    expect(markup).toContain('@aman.bhati__')
    expect(markup).toContain('Untitled 04.12.26')
    expect(markup).toContain('Not collected yet')
    expect(markup).toContain('class="dash-workspace" aria-label="Narrial workspace"')
    expect(markup).toMatch(/<button class="is-active" type="button" aria-current="page">[^]*?<\/svg><span>Contacts<\/span><\/button>/)
  })

  it('filters contacts by metadata and collection state', () => {
    const items = [{
      id: 'one', handle: '@customer', initial: 'C', email: 'hello@example.com', source: 'Welcome post', sourceImage: '',
      lastInteracted: 'Today', joined: 'Joined today', newThisWeek: true, messages: 2, links: 1,
    }]

    expect(filterContacts(items, 'email', '')).toEqual(items)
    expect(filterContacts(items, 'phone', '')).toEqual([])
    expect(filterContacts(items, 'all', 'welcome')).toEqual(items)
  })
})
