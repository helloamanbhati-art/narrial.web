import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Article, TopicPage } from './Article'
import HelpCenter from './HelpCenter'
import { topics } from './guides'
import { articles, docsPath, questions, resolvePage, searchGuides } from './library'

describe('Narrial help center', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['/docs/', '?from=dashboard', null, true],
    ['/docs/comments/keywords/', '', '1', true],
    ['/docs/', '', null, false],
  ] as const)('shows the close button on %s%s only for dashboard tabs', (pathname, search, saved, visible) => {
    vi.stubGlobal('window', { location: { pathname, search } })
    vi.stubGlobal('sessionStorage', { getItem: () => saved })
    expect(renderToStaticMarkup(<HelpCenter />).includes('aria-label="Close documentation"')).toBe(visible)
  })

  it('renders docs before JavaScript loads using only the lightweight docs images', () => {
    const home = renderToStaticMarkup(<HelpCenter pathname="/docs/" prerendered />)
    expect(home).toContain('<h1>How can we help?</h1>')
    expect(home).toContain('/docs-mascot-320.webp')
    expect(home).not.toContain('.png')
    const path = '/docs/comments/keywords/'
    const guide = renderToStaticMarkup(<HelpCenter pathname={path} prerendered />)
    expect(guide).toContain('<h1>Comment keywords</h1>')
    expect(guide).not.toContain('mascot')
    expect(resolvePage(path + 'index.html').article).toBe(resolvePage(path).article)
  })

  it('resolves the index and handles unknown or incomplete links', () => {
    for (const path of ['/docs', '/docs/']) {
      expect(resolvePage(path)).toMatchObject({ missing: false, topic: undefined, article: undefined })
    }
    for (const path of ['/docs/no-topic', '/docs/catalog/no-guide', '/docs/messages/keywords/more/']) {
      expect(resolvePage(path).missing).toBe(true)
    }
  })

  it('renders every topic and article with unique, reloadable links', () => {
    for (const topic of topics) {
      expect(resolvePage(docsPath(topic)).topic).toBe(topic)
      const markup = renderToStaticMarkup(<TopicPage topic={topic} />)
      for (const guide of topic.guides) {
        const href = docsPath(topic, guide)
        expect(markup).toContain('href="' + href + '"')
        expect(resolvePage(href).article?.guide).toBe(guide)
        expect(resolvePage(href.slice(0, -1)).article?.guide).toBe(guide)
      }
    }
    for (const article of articles) {
      const html = renderToStaticMarkup(<Article article={article} />)
      expect(html.match(/<h1>/g)).toHaveLength(1)
      expect(html).not.toContain('**')
      for (const [, href] of html.matchAll(/href="(\/docs\/[^"]*)"/g)) {
        expect(resolvePage(href).missing, href).toBe(false)
      }
    }
  })

  it('uses actual guides for popular results and every common question', () => {
    expect(searchGuides('')).toHaveLength(questions.length)
    for (const [question, slug] of questions) {
      const article = resolvePage('/docs/' + slug).article
      expect(article).toBeDefined()
      expect(searchGuides(question)).toContain(article)
    }
  })

  it('ranks titles and searches article text, ignoring punctuation and case', () => {
    expect(searchGuides('  CONNECT Instagram! ')[0].guide.slug).toBe('connect-instagram')
    expect(searchGuides('comment keywords')[0].href).toBe('/docs/comments/keywords/')
    expect(searchGuides('Monday midnight')[0].href).toBe('/docs/contacts/find/')
    expect(searchGuides('pricing')[0].href).toBe('/docs/settings/access/')
    expect(searchGuides('unrelatedxyz')).toEqual([])
    expect(searchGuides('???')).toEqual([])
  })
})
