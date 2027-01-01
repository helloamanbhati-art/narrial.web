import { useState } from 'react'
import { ExternalLink, ImageIcon } from 'lucide-react'
import type { WebsiteSnapshot } from '../../backend/packages/contracts/src/sales'

export type WebsiteSelection = { skus: string[]; kinds: string[]; mediaIds: string[] }
export const countLabel = (n: number, name: string) => n + ' ' + name + (n === 1 ? '' : 's')
const toggle = (items: string[], key: string) => items.includes(key) ? items.filter(item => item !== key) : [...items, key]
const stockLabel = { in_stock: 'In stock', out_of_stock: 'Out of stock', unknown: 'Stock unknown' }

export function WebsiteReview({ snapshot, onApprove, busy }: {
  snapshot: WebsiteSnapshot
  onApprove?: (selection: WebsiteSelection) => void
  busy: boolean
}) {
  const { products, facts, matches, analysis } = snapshot
  const [skus, setSkus] = useState<string[]>(() => products.map(item => item.sku))
  const [kinds, setKinds] = useState<string[]>(() => facts.map(item => item.kind))
  const [media, setMedia] = useState<string[]>([])
  const mediaIds = matches.filter(item => skus.includes(item.sku) && media.includes(item.mediaId)).map(item => item.mediaId)
  return <div className="site-review">
    <p>{analysis === 'ai' ? 'AI-assisted analysis' : 'Direct page extraction'} · {countLabel(products.length,'product')} · {countLabel(facts.length,'store detail')} · {countLabel(products.reduce((n,item) => n + item.images.length,0),'image')}</p>
    {snapshot.warnings.map(warning => <p key={warning} className="site-warning">{warning}</p>)}
    {onApprove && <p>Check the details against your site. Uncheck anything inaccurate. Approval replaces the previous website selection, including products missing from this scan.</p>}
    <div className="site-results" role="region" aria-label="Website evidence" tabIndex={0}>
      {facts.map(fact => <div className="site-row" key={fact.kind}>
        <label>{onApprove && <input type="checkbox" disabled={busy} checked={kinds.includes(fact.kind)} onChange={() => setKinds(toggle(kinds,fact.kind))} />}
          <span><strong>{fact.kind === 'faq' ? 'FAQ' : fact.kind}</strong>{fact.text}</span></label>
        <a href={fact.url} target="_blank" rel="noreferrer" aria-label={'View source for ' + fact.kind}><ExternalLink /></a>
      </div>)}
      {products.map(item => <div className="site-row" key={item.sku}>
        <div>
          <label>{onApprove && <input type="checkbox" disabled={busy} checked={skus.includes(item.sku)} onChange={() => setSkus(toggle(skus,item.sku))} />}
            {item.images[0] ? <img loading="lazy" referrerPolicy="no-referrer" src={item.images[0]} alt="" /> : <ImageIcon />}
            <span><strong>{item.name}</strong>{item.price === null ? 'Price unknown' : item.currency + ' ' + item.price} · {stockLabel[item.availability]}</span>
          </label>
          <details><summary>Details · {countLabel(item.variants.length,'variant')}</summary>
            {item.description && <p>{item.description}</p>}
            {Object.entries(item.attributes).map(([key,value]) => <p key={key}>{key.replaceAll('_',' ')} · {value}</p>)}
            {item.variants.map(variant => <p key={variant.sku}>{[variant.size,variant.color,variant.shade].filter(Boolean).join(' / ')} · {variant.price == null ? 'Price unknown' : item.currency + ' ' + variant.price} · {stockLabel[variant.availability]}</p>)}
            {item.images.map((url,index) => <a key={index} href={url} target="_blank" rel="noreferrer">Image {index+1} </a>)}
          </details>
        </div>
        <a href={item.url} target="_blank" rel="noreferrer" aria-label={'View ' + item.name}><ExternalLink /></a>
      </div>)}
      {matches.length > 0 && <h2>{onApprove ? 'Confirm suggested post and Reel matches' : 'Confirmed in this scan'}</h2>}
      {matches.map(match => <div className="site-row" key={match.mediaId}>
        <label>{onApprove && <input type="checkbox" disabled={busy || !skus.includes(match.sku)} checked={mediaIds.includes(match.mediaId)} onChange={() => setMedia(toggle(media,match.mediaId))} />}
          <span><strong>{products.find(item => item.sku === match.sku)?.name} · {match.mediaType}</strong>{match.caption}</span></label>
      </div>)}
    </div>
    {onApprove && <button type="button" className="dash-primary" disabled={busy || !(skus.length + kinds.length)}
      onClick={() => onApprove({ skus,kinds,mediaIds })}>Approve for replies ({skus.length+kinds.length})</button>}
  </div>
}
