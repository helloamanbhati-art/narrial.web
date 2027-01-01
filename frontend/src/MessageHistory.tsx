import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { InstagramMessage } from '../../backend/packages/contracts/src/sales'
import type { Contact } from './contacts'
import type { SalesApi } from './sales-api'
import { useSalesRead } from './use-sales-read'

type HistoryPage = { messages: InstagramMessage[]; olderOffset: number | null }
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Bubble({ outgoing, label, date, body }: {
  outgoing: boolean; label: string; date: string | null; body: string
}) {
  return <div className={outgoing ? 'history-bubble is-outgoing' : 'history-bubble'}>
    <small>{label}{date && <> · <time dateTime={date}>{timestamp.format(new Date(date))}</time></>}</small>
    <p dir="auto">{body || 'Message content unavailable'}</p>
  </div>
}

export function HistoryMessages({ messages }: Pick<HistoryPage, 'messages'>) {
  const list = useRef<HTMLOListElement>(null)
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [messages])
  if (!messages.length) return <p role="status">No messages saved for this contact yet.</p>
  return <ol className="history-list" ref={list} tabIndex={0} aria-label="Saved messages">
    {messages.map(item => <li key={item.id}>
      <Bubble outgoing={item.kind === 'HUMAN'} date={item.occurred_at} body={item.body}
        label={item.kind === 'COMMENT' ? 'Comment' : item.kind === 'HUMAN' ? 'You' : 'Direct message'} />
      {item.deliveries.map((reply, index) => {
        const kind = reply.delivery_type === 'PUBLIC_REPLY' ? 'Public reply' : 'Direct message'
        const status = reply.delivery.toLowerCase().replaceAll('_', ' ')
        return <Bubble key={index} outgoing date={reply.sent_at} body={reply.outbound}
          label={`You · ${kind} · ${status}`} />
      })}
    </li>)}
  </ol>
}

export function MessageHistory({ api, contact, onClose }: {
  api: SalesApi; contact: Contact; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [offset, setOffset] = useState(0)
  const [revision, retry] = useState(0)
  const path = contact.conversationId ? `conversations/${encodeURIComponent(contact.conversationId)}?offset=${offset}` : null
  const { data, error } = useSalesRead<HistoryPage>(api, path, revision)
  const olderOffset = data?.olderOffset
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return <dialog className="message-history" ref={dialog} onCancel={onClose}
    aria-labelledby="history-title" aria-describedby="history-contact">
    <header>
      <div><h2 id="history-title">Message history</h2>
        <span id="history-contact">{contact.username ? contact.handle : contact.instagramId}</span></div>
      <button type="button" onClick={onClose} aria-label="Close message history"><X /></button>
    </header>
    {error ? <div role="alert"><p>{error}</p><button type="button" onClick={() => retry(value => value + 1)}>Try again</button></div>
      : path && !data ? <p role="status">Loading messages…</p>
      : <HistoryMessages messages={data?.messages ?? []} />}
    {(offset > 0 || olderOffset != null) && <footer>
      <button type="button" disabled={olderOffset == null} onClick={() => { if (olderOffset != null) setOffset(olderOffset) }}>
        <ChevronLeft />Older</button>
      <button type="button" disabled={!offset} onClick={() => setOffset(offset - 50)}>Newer<ChevronRight /></button>
    </footer>}
  </dialog>
}
