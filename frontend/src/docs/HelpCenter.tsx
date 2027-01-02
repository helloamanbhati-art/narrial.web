import { ArrowRight, ArrowUpRight, ChevronRight, Headphones, House, Menu, Moon, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { topics, type Topic } from './guides'
import { docsPath, questions, resolvePage, supportUrl } from './library'
import { Article, TopicPage } from './Article'
import { SearchButton, SearchDialog } from './Search'
import './help-center.css'

function Navigation({ active, path }: { active?: Topic; path: string }) {
  return <nav className="docs-nav" aria-label="Documentation">
    <a className="nav-home" href="/docs/" aria-current={path === '/docs/' ? 'page' : undefined}>
      <House aria-hidden="true" />Help center
    </a>
    {topics.map(topic => <div key={topic.slug}>
      {topic.slug === 'getting-started' && <p className="eyebrow">Guides</p>}
      {topic.slug === 'catalog' && <p className="eyebrow">Workspace</p>}
      {topic.slug === 'troubleshooting' && <p className="eyebrow">Support</p>}
      <details open={active === topic || (!active && topic === topics[0])}>
        <summary><topic.icon aria-hidden="true" />{topic.title}<ChevronRight className="disclosure" aria-hidden="true" /></summary>
        <div className="subnav">
          {topic.guides.map(guide => <a key={guide.slug} href={docsPath(topic, guide)}
            aria-current={docsPath(topic, guide) === path ? 'page' : undefined}>{guide.title}</a>)}
        </div>
      </details>
    </div>)}
    <a className="nav-support" href={supportUrl}><Headphones aria-hidden="true" />Contact support<ArrowUpRight aria-hidden="true" /></a>
  </nav>
}

function HelpHome({ search }: { search: () => void }) {
  return <>
    <section className="docs-hero">
      <div className="hero-drawing" aria-hidden="true">
        <svg viewBox="0 0 410 250" fill="none">
          <path d="M4 233c-12-97 154-81 109-136-20-24-56 34-6 34 35 0 21-58 58-82" stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round"/>
          <g stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" transform="translate(160 21) rotate(6)">
            <path d="M0 17 43 0 32 35 19 24 12 31 12 21Z" fill="var(--paper)"/>
            <path d="m12 31 4-10L43 0 12 21m4 0 3 3"/>
          </g>
          <path d="M60 46q0 14 13 14-13 0-13 14 0-14-13-14 13 0 13-14Zm319 40q0 17 15 17-15 0-15 17 0-17-15-17 15 0 15-17ZM108 189q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9Z" fill="currentColor"/>
          <path d="m344 64 8-16m3 24 16-9m-40-3 1-13" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
        </svg>
        <img src="/narrial-mascot.png" alt="" />
      </div>
      <h1>How can we help?</h1>
      <p>Guides and answers for using Narrial AI with Instagram.</p>
      <SearchButton large onClick={search} />
    </section>
    <section className="home-section">
      <h2>Browse by topic</h2>
      <div className="topics">
        {topics.map(topic => <a className="topic-card" href={docsPath(topic)} key={topic.slug}>
          <span className="topic-icon" data-topic={topic.slug}><topic.icon aria-hidden="true" /></span>
          <h3>{topic.title}</h3>
          <p>{topic.description}</p>
          <span className="topic-count">{topic.guides.length} articles <ArrowRight aria-hidden="true" /></span>
        </a>)}
      </div>
    </section>
    <section className="home-section">
      <h2>Common questions</h2>
      {questions.map(([question, slug]) => <a key={slug} href={'/docs/' + slug + '/'} className="question">{question}<ChevronRight aria-hidden="true" /></a>)}
    </section>
  </>
}

function readTheme() {
  try { return localStorage.getItem('narrial-docs-theme') !== 'light' } catch { return true }
}

function closeDocumentation() {
  window.close()
  // Browsers can refuse to close a tab opened manually.
  if (!window.closed) window.location.replace('/')
}

export default function HelpCenter() {
  const { topic, article, missing } = resolvePage(window.location.pathname)
  const fromDashboard = new URLSearchParams(window.location.search).get('from') === 'dashboard'
  const [canClose] = useState(() => {
    try { return fromDashboard || sessionStorage.getItem('narrial-dashboard-docs') === '1' }
    catch { return fromDashboard }
  })
  useEffect(() => {
    if (!fromDashboard) return
    // Docs links reload the page. Keep the close control in this tab only.
    try { sessionStorage.setItem('narrial-dashboard-docs', '1') } catch { /* Storage unavailable */ }
  }, [fromDashboard])
  const [dark, setDark] = useState(readTheme)
  const search = useRef<HTMLDialogElement>(null)
  const drawer = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff')
  }, [dark])
  const showSearch = () => {
    drawer.current?.close()
    search.current?.showModal()
    search.current?.querySelector('input')?.focus()
  }

  useEffect(() => {
    const name = missing ? 'Page not found' : article?.guide.title ?? topic?.title
    document.title = (name ? name + ' · ' : '') + 'Narrial AI Help Center'
    document.querySelector('meta[name="description"]')?.setAttribute('content',
      article?.guide.intro ?? topic?.description ?? 'Search Narrial AI guides for Instagram automations, your store catalog, contacts and analytics.')
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        showSearch()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [article, topic, missing])

  const navigation = <Navigation active={topic} path={missing ? '' : docsPath(topic, article?.guide)} />
  return <div className="help" data-theme={dark ? 'dark' : 'light'}>
    <a className="skip-link" href="#content">Skip to content</a>
    <header className="docs-header">
      <div className="header-inner">
        <button className="icon-action menu-open" aria-label="Open documentation menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><Menu /></button>
        <a href="/docs/" className="docs-brand"><img src="/narrial-logo.png" alt="" />Narrial AI<span>Docs</span></a>
        <SearchButton onClick={showSearch} />
        <div className="header-links">
          <a className="contact" href={supportUrl}>Contact support</a>
          <button className="icon-action" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => {
            setDark(!dark)
            try { localStorage.setItem('narrial-docs-theme', dark ? 'light' : 'dark') } catch { /* Session only */ }
          }}>{dark ? <Sun /> : <Moon />}</button>
          <a className="open-app" href="/">Open Narrial <ArrowUpRight aria-hidden="true" /></a>
          {canClose && <button type="button" className="icon-action close-docs" aria-label="Close documentation"
            title="Close documentation" onClick={closeDocumentation}><X aria-hidden="true" /></button>}
        </div>
      </div>
    </header>
    <div className="docs-layout">
      <aside className="docs-sidebar">{navigation}</aside>
      <main id="content" tabIndex={-1}>
        {missing ? <section className="missing"><h1>That guide couldn’t be found</h1><a href="/docs/">Browse all topics</a></section>
          : article ? <Article article={article} /> : topic ? <TopicPage topic={topic} /> : <HelpHome search={showSearch} />}
        <footer className="docs-footer">Still need help? <a href={supportUrl}>Contact support <ArrowUpRight aria-hidden="true" /></a></footer>
      </main>
    </div>
    <dialog className="docs-drawer" aria-label="Documentation menu" ref={drawer} onClick={e => {
      if (e.target === e.currentTarget) drawer.current?.close()
    }}>
      <div><button className="icon-action" aria-label="Close menu" onClick={() => drawer.current?.close()}><X /></button>
      {navigation}<a className="open-app" href="/">Open Narrial <ArrowUpRight aria-hidden="true" /></a></div>
    </dialog>
    <SearchDialog dialog={search} />
  </div>
}
