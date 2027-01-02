import { useEffect, useRef } from 'react'
import { ArrowRight, ArrowUpRight, Check, CircleCheck, Globe, Link2, Sparkles, X } from 'lucide-react'
import './whats-new.css'

function WebsitePreview() {
  return <div className="website-preview" role="img" aria-label="Example Instagram conversation. A shopper asks about ivory sandals and Narrial replies with the approved price of ₹1,499.">
    <div className="website-preview-bar">
      <i /><i /><i />
      <span><Globe />yourstore.com</span>
      <strong><CircleCheck />Connected</strong>
    </div>
    <div className="website-preview-store">
      <b>Approved for replies</b>
      <div><img src="/products/womens-sandal-ivory.png" alt="" />
        <span>Ivory woven sandals<strong>₹1,499</strong></span>
      </div>
      <span><Check />In stock</span>
      <span><Check />Free delivery over ₹999</span>
    </div>
    <div className="website-preview-chat">
      <b><img src="/instagram-logo.png" alt="" />Instagram DM</b>
      <span>How much are the ivory sandals?</span>
      <div>They’re ₹1,499 a pair.</div>
      <strong><Sparkles />Based on approved details</strong>
    </div>
  </div>
}

export function WhatsNewDialog({ onClose, onConnect }: { onClose: () => void; onConnect?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog className="whats-new" ref={dialog} aria-labelledby="whats-new-title"
    onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}
    onClose={event => {
      onClose()
      if (event.currentTarget.returnValue === 'connect') onConnect?.()
    }}>
    <form method="dialog">
      <header>
        <span><Sparkles aria-hidden="true" />What’s new</span>
        <button aria-label="Close what's new"><X aria-hidden="true" /></button>
      </header>
      <WebsitePreview />
      <div className="whats-new-body">
        <span><Link2 aria-hidden="true" />Website Connect</span>
        <h2 id="whats-new-title">Use your website to answer Instagram DMs</h2>
        <ul>
          <li><Check /><span>Paste your store URL to <strong>import products and prices</strong> without retyping them.</span></li>
          <li><Check /><span><strong>Check the sources</strong> and approve only the details you want in replies.</span></li>
          <li><Check /><span><strong>Match products to posts and Reels</strong> so Narrial knows what “How much?” refers to.</span></li>
          <li><Check /><span>Give shoppers <strong>consistent answers</strong> about stock, shipping and returns.</span></li>
        </ul>
        <footer>
          <a href="/docs/catalog/connect-website/?from=dashboard" target="_blank" rel="noopener">Setup guide <ArrowUpRight aria-hidden="true" /></a>
          {onConnect ? <button value="connect">Connect website <ArrowRight aria-hidden="true" /></button> : <button>Done</button>}
        </footer>
      </div>
    </form>
  </dialog>
}
