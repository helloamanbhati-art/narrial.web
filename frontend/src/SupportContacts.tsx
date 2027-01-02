import { useEffect, useRef, useState } from 'react'
import { Check, CircleHelp, Copy, Mail } from 'lucide-react'

const email = 'helloamanbhati@gmail.com'
const phone = '9358587006'

function CopyContact({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (status !== 'copied') return
    const timer = window.setTimeout(() => setStatus('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return <>
    <button type="button" aria-label={`Copy ${label}`} title={`Copy ${value}`} onClick={copy}>
      {status === 'copied' ? <Check /> : <Copy />}
    </button>
    <span role="status" className={status === 'failed' ? 'dash-support-fallback' : 'sr-only'}>
      {status === 'failed' ? <>Copy manually<br /><span>{value}</span></> : status === 'copied' ? `Copied ${label}` : ''}
    </span>
  </>
}

export function SupportContacts() {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function closeOutside(event: Event) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])

  return <div className="dash-support" ref={container} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }
  }}>
    <button type="button" ref={trigger} aria-expanded={open} aria-controls="support-contacts" onClick={() => setOpen(!open)}>
      <CircleHelp /><span>Help and support</span>
    </button>
    <div className="dash-support-panel" id="support-contacts" hidden={!open}>
      <a href="https://www.instagram.com/narrialai/" target="_blank" rel="noopener noreferrer" title="@narrialai">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
          <circle cx="12" cy="12" r="4.5" /><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
        Instagram
      </a>
      <div>
        <a href={`mailto:${email}`} title={email}><Mail />Email</a>
        <CopyContact label="email address" value={email} />
      </div>
      <div>
        <a href={`https://wa.me/91${phone}`} target="_blank" rel="noopener noreferrer" title={`+91 ${phone}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M3.7 17.1a9.6 9.6 0 1 1 3.4 3.3L2.4 22z" />
            <path fill="currentColor" stroke="none" d="M8 6.8q.9-.5 1.4.3l1.1 2.5q.2.5-.4 1l-.7.9q1.2 2.4 3.9 3.3l1.2-1.4q.3-.4.9-.1l2.3 1.1q.5.3.2 1.3c-.5 1.6-2.5 2.1-4.2 1.5-3.6-1.2-6.9-4.7-7-7.4Q6.6 8 8 6.8" />
          </svg>
          WhatsApp
        </a>
        <CopyContact label="WhatsApp number" value={phone} />
      </div>
    </div>
  </div>
}
