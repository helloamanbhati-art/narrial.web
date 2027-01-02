import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleAlert, FileText, Link2 } from 'lucide-react'
import { useState } from 'react'
import { matchesComment } from '../../../backend/packages/contracts/src/sales'
import { matchesChatTrigger, type ChatTriggerMode } from '../chat-automation'
import type { Topic } from './guides'
import { articles, docsPath } from './library'

function KeywordTester({ kind }: { kind: 'chat' | 'comment' }) {
  const comment = kind === 'comment'
  const [mode, setMode] = useState<ChatTriggerMode>('contains')
  const [keyword, setKeyword] = useState(comment ? 'link' : 'price')
  const [message, setMessage] = useState(comment ? 'Link please!' : 'What’s the price?')
  const matches = comment
    ? matchesComment(message, { keywordMode: 'keywords', keywordMatch: mode === 'exact' ? 'exact' : 'contains', keywords: [keyword] })
    : matchesChatTrigger(message, { mode, keywords: [keyword], caseInsensitive: true })
  return <div className="tester">
    <label>Match<select value={mode} onChange={event => setMode(event.target.value as ChatTriggerMode)}>
      <option value="contains">Contains keyword</option>
      <option value="exact">{comment ? 'Exact word' : 'Exact match'}</option>
      {!comment && <><option value="starts_with">Starts with keyword</option><option value="any">Any incoming message</option></>}
    </select></label>
    <label>Keyword<input value={keyword} maxLength={80} disabled={mode === 'any'} onChange={event => setKeyword(event.target.value)} /></label>
    <label>Sample {comment ? 'comment' : 'DM'}<input value={message} onChange={event => setMessage(event.target.value)} /></label>
    <span role="status" data-match={matches}>{matches ? <Check /> : <CircleAlert />}{matches ? 'Matches the trigger' : 'No match'}</span>
    <small>Local preview only. Capitalization is ignored.</small>
  </div>
}

function format(text: string) {
  return text.split('**').map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)
}

function Breadcrumb({ topic, current }: { topic: Topic; current?: string }) {
  return <nav className="breadcrumb" aria-label="Breadcrumb">
    <a href="/docs/">Help center</a><ChevronRight aria-hidden="true" />
    {current ? <><a href={docsPath(topic)}>{topic.title}</a><ChevronRight aria-hidden="true" /><span>{current}</span></> : topic.title}
  </nav>
}

export function TopicPage({ topic }: { topic: Topic }) {
  return <div className="topic-page">
    <Breadcrumb topic={topic} />
    <span className="topic-icon" data-topic={topic.slug}><topic.icon aria-hidden="true" /></span>
    <h1>{topic.title}</h1>
    <p className="intro">{topic.description}</p>
    {topic.guides.map(guide => <a key={guide.slug} className="guide-link" href={docsPath(topic, guide)}>
      <FileText aria-hidden="true" /><div><h2>{guide.title}</h2><p>{guide.intro}</p></div><ChevronRight aria-hidden="true" />
    </a>)}
  </div>
}

function CopyLink() {
  const [label, setLabel] = useState('Copy link')
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname)
      setLabel('Copied')
    } catch { setLabel('Copy URL from address bar') }
  }
  return <button className="copy-link" onClick={copy} aria-live="polite">
    {label === 'Copied' ? <Check /> : <Link2 />}{label}
  </button>
}

export function Article({ article }: { article: typeof articles[number] }) {
  const { topic, guide } = article
  const index = articles.indexOf(article)
  const previous = articles[index - 1]
  const next = articles[index + 1]
  return <>
    <Breadcrumb topic={topic} current={guide.title} />
    <div className="reader">
      <article>
        <h1>{guide.title}</h1>
        <p className="intro">{guide.intro}</p>
        {guide.sections.map((section, i) => <section key={section.heading} id={'section-' + (i + 1)}>
          <h2>{section.heading}</h2>
          {section.text && <p>{format(section.text)}</p>}
          {section.steps && <ol>{section.steps.map(step => <li key={step}>{format(step)}</li>)}</ol>}
          {section.note && <aside className="note"><CircleAlert aria-hidden="true" /><p>{format(section.note)}</p></aside>}
          {section.demo && <KeywordTester kind={section.demo} />}
        </section>)}
        <nav className="pagination" aria-label="More guides">
          {previous && <a href={previous.href}><ArrowLeft aria-hidden="true" /><span><small>Previous</small>{previous.guide.title}</span></a>}
          {next && <a href={next.href}><span><small>Next</small>{next.guide.title}</span><ArrowRight aria-hidden="true" /></a>}
        </nav>
      </article>
      <aside className="article-tools">
        <nav aria-label="On this page">
          <p className="eyebrow">On this page</p>
          {guide.sections.map((section, i) => <a key={section.heading} href={'#section-' + (i + 1)}>{section.heading}</a>)}
        </nav>
        <CopyLink />
      </aside>
    </div>
  </>
}
