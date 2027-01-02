import { topics, type Guide, type Topic } from './guides'

export const supportUrl = 'mailto:hello@narrial.com?subject=Narrial%20AI%20support'

export function docsPath(topic?: Topic, guide?: Guide) {
  return '/docs/' + (topic ? topic.slug + '/' : '') + (guide ? guide.slug + '/' : '')
}

export const articles = topics.flatMap(topic => topic.guides.map(guide => ({
  topic, guide, href: docsPath(topic, guide),
})))

export function resolvePage(pathname: string) {
  const path = pathname.endsWith('/') ? pathname : pathname.replace(/\/index\.html$/, '') + '/'
  const article = articles.find(item => item.href === path)
  const topic = article?.topic ?? topics.find(item => docsPath(item) === path)
  return { topic, article, missing: !topic && path !== '/docs/' }
}

export function pageMetadata({ topic, article, missing }: ReturnType<typeof resolvePage>) {
  const name = missing ? 'Page not found' : article?.guide.title ?? topic?.title
  return {
    title: (name ? name + ' · ' : '') + 'Narrial AI Help Center',
    description: article?.guide.intro ?? topic?.description ?? 'Search Narrial AI guides for Instagram automations, your store catalog, contacts and analytics.',
  }
}

export const questions = [
  ['How do I connect my Instagram account?', 'getting-started/connect-instagram'],
  ['How do I send a DM when someone comments a keyword?', 'getting-started/first-automation'],
  ['Why isn’t my automation triggering?', 'troubleshooting/no-trigger'],
  ['Why are my link clicks missing from Stats?', 'stats/clicks'],
  ['How do I update prices and availability?', 'catalog/refresh'],
]

const normalize = (value: string) => value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

const index = articles.map(article => {
  const { guide, topic } = article
  const content = guide.sections.flatMap(section => [
    section.heading, section.text, ...(section.steps ?? []), section.note,
  ])
  const keywords = questions.filter(([, slug]) => article.href === '/docs/' + slug + '/').map(([q]) => q)
  return {
    article, title: normalize(guide.title), topic: normalize(topic.title),
    body: normalize([guide.intro, ...content, ...keywords].join(' ')),
  }
})

export function searchGuides(query: string) {
  const phrase = normalize(query)
  if (!phrase) return query.trim() ? [] : questions.flatMap(([, slug]) =>
    articles.filter(article => article.href === '/docs/' + slug + '/'))
  const words = phrase.split(' ')
  return index.flatMap(({ article, title, topic, body }) => {
    const weights = words.map(word => title.includes(word) ? 5 : topic.includes(word) ? 3 : body.includes(word) ? 1 : 0)
    if (weights.includes(0)) return []
    const score = weights.reduce<number>((sum, value) => sum + value, 0) + (title.includes(phrase) ? 10 : 0)
    return [{ article, score }]
  }).sort((a, b) => b.score - a.score).map(result => result.article)
}
