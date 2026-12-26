import type { CatalogProduct, SalesDecision, SalesIntent, Variant } from '@narrial/contracts'
import { fresh, type knowledge } from './catalog.js'

export type SalesKnowledge = Awaited<ReturnType<typeof knowledge>>
export type SalesInput = {
  text: string
  catalog: readonly CatalogProduct[]
  mapped: readonly string[]
  previous: string | null
  priorVariant?: SalesDecision['variant']
  history?: readonly string[]
  caption?: string
  hasMedia?: boolean
  knowledge: SalesKnowledge
}
export type Understanding = { intent: SalesIntent; size: string; color: string; shade: string; budget: number | null }
export const salesIntents: SalesIntent[] = ['price','availability','variant','product_link','recommendation','delivery','return','payment','objection','buying_interest','complaint','unrelated']

const lower = (text: string) => text.toLocaleLowerCase().trim()
const eq = (a: string, b: string) => lower(a) === lower(b)
const terms = (text: string): string[] => lower(text).match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []
const colors = { black: ['black', 'kala', 'kaala', 'काला'], white: ['white', 'safed', 'सफेद'], red: ['red', 'laal', 'लाल'], blue: ['blue', 'neela'], green: ['green', 'hara'] }

export function understand(input: SalesInput): Understanding {
  const text = lower(input.text)
  const words = terms(text)
  const size = text.match(/\bsize\s*([\d.]+|xxl|xl|xs|s|m|l)\b/i)?.[1] ?? ''
  const variants = input.catalog.flatMap(product => product.variants)
  const color = Object.entries(colors).find(([, names]) => names.some(name => words.includes(name)))?.[0] ??
    variants.find(variant => variant.color && words.includes(lower(variant.color)))?.color ?? ''
  const shade = variants.find(variant => variant.shade && text.includes(lower(variant.shade)))?.shade ?? ''
  const amount = text.match(/(?:under|below|budget(?: of)?|up to|within|तक)\s*(?:₹|rs\.?\s*|inr\s*|\$)?\s*([\d,]+(?:\.\d+)?)/i)?.[1]
  const budget = amount ? Number(amount.replaceAll(',', '')) : null
  let intent: SalesIntent = 'unrelated'
  if (/complaint|scam|broken|wrong item|never arrived|fraud|refund.*not|human|agent/.test(text)) intent = 'complaint'
  else if (/return|exchange|refund|वापसी/.test(text)) intent = 'return'
  else if (/deliver|shipping|courier|डिलीवरी/.test(text)) intent = 'delivery'
  else if (/cod|payment|cash on|भुगतान/.test(text)) intent = 'payment'
  else if (budget !== null || /alternative|similar|cheaper|recommend|suggest|options|sasta|सस्ता/.test(text)) intent = 'recommendation'
  else if (/\bprice\b|\bcost\b|how much|kitn[aei]|daam|दाम|कीमत/.test(text)) intent = 'price'
  else if (/\blink\b|website|url/.test(text)) intent = 'product_link'
  else if (size || color || shade || /\bsize\b|colou?r|shade/.test(text)) intent = 'variant'
  else if (/stock|available|mil jayega|उपलब्ध/.test(text)) intent = 'availability'
  else if (/buy|order|purchase|lena|खरीद/.test(text)) intent = 'buying_interest'
  else if (/expensive|too much|mehenga/.test(text)) intent = 'objection'
  return { intent, size, color, shade, budget }
}

export function productReference(text: string, products: readonly CatalogProduct[]) {
  const words = terms(text)
  const normalized = words.join(' ')
  return products.filter(product => text.includes(product.url) || words.includes(lower(product.sku)) ||
    product.variants.some(variant => words.includes(lower(variant.sku)) || (variant.url && text.includes(variant.url))) ||
    (` ${normalized} `).includes(` ${terms(product.name).join(' ')} `))
}

function ranked(input: SalesInput) {
  const search = new Set(terms(`${input.text} ${input.caption ?? ''}`).filter(word => word.length > 2 &&
    !['price','link','size','color','available','what','about','anything','under','have','this','for','the','want'].includes(word)))
  return input.catalog.map(product => ({
    product,
    score: terms(product.name).filter(term => search.has(term)).length * 3 +
      [...new Set(terms([product.category, product.description, ...Object.values(product.attributes)].join(' ')))].filter(term => search.has(term)).length,
  })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score)
}

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en', {
    style: 'currency', currency, minimumFractionDigits: 0,
  }).format(amount)
const matchesVariant = (variant: Variant, query: SalesDecision['variant']) =>
  (!query?.size || eq(variant.size, query.size)) && (!query?.color || eq(variant.color, query.color)) &&
  (!query?.shade || eq(variant.shade, query.shade))

export function decide(input: SalesInput, understanding = understand(input), now = Date.now()): SalesDecision {
  const { intent, size, color, shade, budget } = understanding
  const mapped = input.catalog.filter(product => input.mapped.includes(product.id))
  const exact = productReference(input.text, mapped.length === 1 ? [] : mapped.length ? mapped : input.catalog).filter(product => fresh(product, now))
  const previous = input.hasMedia ? undefined : input.catalog.find(product => product.id === input.previous)
  const chosen = mapped.length === 1 ? mapped[0] : exact.length === 1 ? exact[0] : mapped.length || exact.length ? undefined : previous
  const query = { ...(previous && previous.id === chosen?.id && !input.hasMedia ? input.priorVariant : {}), ...(size ? { size } : {}), ...(color ? { color } : {}), ...(shade ? { shade } : {}) }
  const variantRequested = Boolean(query.size || query.color || query.shade)
  const language = input.knowledge.business.language
  const hi = language !== 'en' && /[\u0900-\u097f]/.test(input.text) || language === 'hi'
  const hinglish = !hi && (language === 'hinglish' || (language === 'match' && /\b(kitn[aei]|hai|hain|chahiye|milega|daam|kya|sasta|mein|wala)\b/i.test(input.text)))
  const say = (en: string, roman: string, hindi: string) => hi ? hindi : hinglish ? roman : en
  const result = (action: SalesDecision['action'], reply: string, reason: string, products: CatalogProduct[] = [], refs?: string[]): SalesDecision => ({
    intent, action, product_ids: products.map(product => product.id),
    fact_references: refs ?? products.map(product => `${product.id}:${product.version}`),
    reply_text: reply, reason_code: reason,
    ...(variantRequested ? { variant: query } : {}),
  })
  if (intent === 'complaint') return result('handoff', '', 'MERCHANT_ASSISTANCE')
  const policyKinds = intent === 'return' ? (/exchange/i.test(input.text) ? ['exchange'] : ['return']) :
    intent === 'delivery' ? (/shipping/i.test(input.text) ? ['shipping', 'delivery'] : ['delivery', 'shipping']) : intent === 'payment' ? ['payment'] : []
  const faq = input.knowledge.policies.find(policy => policy.kind === 'faq' && policy.text.includes('\n') &&
    eq(policy.text.split('\n')[0].replace(/\?$/, ''), input.text.replace(/\?$/, '')))
  if (policyKinds.length || faq) {
    const policy = faq ?? policyKinds.map(kind => input.knowledge.policies.find(p => p.kind === kind)).find(Boolean)
    const text = policy?.kind === 'faq' ? policy.text.split('\n').slice(1).join('\n') : policy?.text
    return text ? result('reply', text, 'APPROVED_POLICY', [], [`${policy!.id}:${policy!.version}`]) : result('handoff', '', 'MISSING_POLICY')
  }
  if (intent === 'unrelated') return result('no_reply', '', 'UNSUPPORTED_INTENT')
  const clarification = () => {
    const matches = (mapped.length ? mapped : exact.length ? exact : ranked(input).map(row => row.product))
      .filter(product => fresh(product, now)).slice(0, 3)
    const names = matches.map(product => product.name).join(' / ')
    return names ? result('clarify', say(`Which product did you mean: ${names}?`, `Aapka matlab kaunsa product hai: ${names}?`, `आपका मतलब कौन-सा प्रोडक्ट है: ${names}?`),
      'PRODUCT_CLARIFICATION', matches) : result('clarify', say('Which product are you asking about?', 'Aap kis product ke baare mein pooch rahe hain?', 'आप किस प्रोडक्ट के बारे में पूछ रहे हैं?'), 'PRODUCT_CLARIFICATION')
  }
  const verified = chosen && fresh(chosen, now)
  const matching = verified ? chosen.variants.filter(variant => matchesVariant(variant, query)) : []
  const selected = variantRequested && matching.length === 1 ? matching[0] : null
  const stock = selected?.availability ?? (variantRequested ? 'unknown' : chosen?.availability)
  const unavailable = stock === 'out_of_stock' || (variantRequested && verified && chosen.variants.length > 0 && matching.length === 0)
  if (intent === 'recommendation' || intent === 'objection' || unavailable) {
    if (mapped.length > 1 && !chosen) return clarification()
    const rankedProducts = ranked(input)
    const category = chosen?.category ?? rankedProducts[0]?.product.category
    const currency = chosen?.currency ?? (/₹|\binr\b|\brs\b/i.test(input.text) ? 'INR' : /\$/.test(input.text) ? null : undefined)
    if (budget !== null && (currency === null || (!currency && new Set(input.catalog.map(p => p.currency)).size > 1))) {
      return result('clarify', say('Which currency is your budget in?', 'Budget kis currency mein hai?', 'आपका बजट किस मुद्रा में है?'), 'BUDGET_CURRENCY')
    }
    const ceiling = budget ?? (intent === 'objection' || /cheaper|sasta/i.test(input.text) ? selected?.price ?? chosen?.price ?? -1 : Infinity)
    const style = chosen?.attributes.style
    const options = input.catalog.filter(product => product.id !== chosen?.id && fresh(product, now) &&
      (!category || eq(product.category, category)) && (!currency || product.currency === currency) &&
      (!style || eq(product.attributes.style ?? '', style)))
      .flatMap(product => {
        const variant = variantRequested ? product.variants.find(variant => matchesVariant(variant, query) && variant.availability === 'in_stock' && (variant.price ?? product.price ?? Infinity) <= ceiling) : null
        const amount = variant?.price ?? product.price
        const url = variant?.url ?? product.url
        return (variantRequested ? variant : product.availability === 'in_stock') && amount !== null && amount <= ceiling ? [{ product, amount, url }] : []
      }).sort((a, b) => a.amount - b.amount).slice(0, 3)
    const intro = unavailable ? say('That option is unavailable.', 'Woh option abhi available nahi hai.', 'वह विकल्प अभी उपलब्ध नहीं है।') : ''
    const proposals = options.map(({ product, amount, url }) => `${product.name} — ${money(amount, product.currency)}\n${url}`)
    const picked = [...(unavailable && chosen ? [chosen] : []), ...options.map(option => option.product)]
    if (proposals.length) return result('recommend', [intro, ...proposals].filter(Boolean).join('\n'), 'VERIFIED_ALTERNATIVES', picked)
    return result('reply', [intro, say('I couldn’t find a verified match. The shop can help.', 'Verified match nahi mila. Shop aapki help kar sakti hai.', 'कोई सत्यापित विकल्प नहीं मिला। दुकान आपकी मदद कर सकती है।')].filter(Boolean).join(' '), 'NO_VERIFIED_ALTERNATIVES', picked)
  }
  if (!chosen) return clarification()
  if (!verified) return result('handoff', '', 'CATALOG_FACTS_STALE', [chosen])
  const amount = selected?.price ?? chosen.price
  const url = selected?.url ?? chosen.url
  if (variantRequested && (!selected || selected.availability === 'unknown')) return result('handoff', '', 'VARIANT_NOT_VERIFIED', [chosen])
  if (intent === 'price' && amount !== null) {
    const formatted = money(amount, chosen.currency)
    return result('reply', say(`${chosen.name} is ${formatted}. Here’s the product link:`, `${chosen.name} ka price ${formatted} hai. Yeh raha link:`, `${chosen.name} की कीमत ${formatted} है। यह रहा लिंक:`) + '\n' + url, 'VERIFIED_PRICE', [chosen])
  }
  if ((intent === 'availability' || intent === 'variant') && stock === 'in_stock') {
    const name = selected ? [chosen.name, selected.size && `size ${selected.size}`, selected.color, selected.shade].filter(Boolean).join(' · ') : chosen.name
    return result('reply', say(`Yes, ${name} is in stock.`, `Haan, ${name} stock mein hai.`, `हाँ, ${name} स्टॉक में है।`), 'VERIFIED_STOCK', [chosen])
  }
  if ((intent === 'product_link' || intent === 'buying_interest') && stock === 'in_stock') {
    return result('reply', say(`Here’s ${chosen.name}:`, `Yeh raha ${chosen.name} ka link:`, `यह रहा ${chosen.name} का लिंक:`) + '\n' + url, 'VERIFIED_LINK', [chosen])
  }
  return result('handoff', '', 'MISSING_VERIFIED_FACT', [chosen])
}
