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
  lastReply?: SalesDecision
  directMessage?: boolean
  caption?: string
  hasMedia?: boolean
  knowledge: SalesKnowledge
}
export type Understanding = { intent: SalesIntent; size: string; color: string; shade: string; budget: number | null; policies?: SalesIntent[] }
export const salesIntents: SalesIntent[] = ['price','availability','variant','product_link','product_details','recommendation','delivery','return','payment','objection','buying_interest','complaint','unrelated']

const lower = (text: string) => text.toLocaleLowerCase().trim()
const eq = (a: string, b: string) => lower(a) === lower(b)
const terms = (text: string): string[] => lower(text).match(/[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*/gu) ?? []
const colors = { black: ['black', 'kala', 'kaala', 'काला'], white: ['white', 'safed', 'सफेद'], red: ['red', 'laal', 'लाल'], blue: ['blue', 'neela'], green: ['green', 'hara'] }

const sizePattern = /\b(?:size|sz|uk|eu|us)(?:\s*[:=-]?\s*(\d{1,3}(?:\.\d+)?)|[\s:=-]+(xxxl|xxl|xl|xxs|xs|s|m|l))\b|साइज़?\s*(\d{1,3})/i
const support = /\b(complaint|scam|broken|damaged|missing|fraud|human|agent|manager|support|cancel|tracking|track|delayed|failed|charged|debited|dispute)\b|wrong (?:item|product|size)|(?:never|not|haven't) (?:received|arrived|delivered|refunded)|refund.*(?:not|pending)|(?:where(?:'s| is)|status of) my order|my order|order (?:status|id|number|#)|order (?:kab|kahan)|paise kat|nahi mila|ऑर्डर कहाँ|शिकायत|खराब|रिफंड नहीं/i

export function understand(input: SalesInput): Understanding {
  const text = lower(input.text.normalize('NFKC')).replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
  const words = terms(text)
  const variants = input.catalog.flatMap(product => product.variants)
  const explicit = text.match(sizePattern)
  const shortSize = text.match(/^(?:(?:what about|and|in|actually|no|aur)\s+)?(\d{1,3}(?:\.\d+)?|xxxl|xxl|xl|xxs|xs|s|m|l)(?:\s+(?:please|pls|plz|wala|hai))?[?!.]*$/i)?.[1]
  const namedSize = text.match(/\b(?:size\s+|wear\s+|in\s+)(extra small|extra large|small|medium|large)\b|\b(extra small|extra large|small|medium|large)\s+size\b/i)
  const sizeAliases: Record<string,string> = { 'extra small':'xs',small:'s',medium:'m',large:'l','extra large':'xl' }
  const size = explicit?.[1] ?? explicit?.[2] ?? explicit?.[3] ?? sizeAliases[namedSize?.[1] ?? namedSize?.[2] ?? ''] ?? (shortSize && (input.previous || input.mapped.length || input.lastReply?.reason_code === 'VARIANT_CLARIFICATION') ? shortSize : '')
  const color = Object.entries(colors).find(([, names]) => names.some(name => words.includes(name)))?.[0] ??
    variants.find(variant => variant.color && words.includes(lower(variant.color)))?.color ?? ''
  const shade = variants.find(variant => variant.shade && words.includes(lower(variant.shade)))?.shade ?? ''
  const limit = text.match(/(?:\b(?:under|below|budget(?: of)?|up to|within|max)\s*[:=]?\s*(?:₹|rs\.?|inr|\$)?\s*)([\d,]+(?:\.\d+)?)\s*(k\b)?/i)
    ?? text.match(/([\d,]+(?:\.\d+)?)\s*(k\b)?\s*(?:tak\b|ke (?:andar|niche)|से कम|तक)/i)
  const budget = limit ? Number(limit[1].replaceAll(',', '')) * (limit[2] ? 1000 : 1) : null
  const policies: SalesIntent[] = []
  if (/\b(returns?|exchange|refunds?)\b|वापसी|रिटर्न|एक्सचेंज/.test(text)) policies.push('return')
  if (/\b(deliver\w*|shipping|courier|ship)\b|डिलीवरी|शिपिंग/.test(text.replace(/cash on delivery/g, 'cod'))) policies.push('delivery')
  if (/\b(cod|payments?|upi|cash on|pay online)\b|भुगतान|कैश ऑन/.test(text)) policies.push('payment')
  let intent: SalesIntent = 'unrelated'
  if (support.test(text)) intent = 'complaint'
  else if (budget !== null || /\b(alternative\w*|similar|cheaper|recommend\w*|suggest\w*|options|sasta|sasti)\b|सस्ता/.test(text)) intent = 'recommendation'
  else if (/\b(price|prices|prize|prc|pp|cost|rate|mrp|daam|kitne ka|kitne ki)\b|दाम|कीमत/.test(text) &&
    !/(?:shipping|delivery|courier) (?:price|cost|rate)|(?:price|cost) (?:of|for) (?:shipping|delivery)/.test(text)) intent = 'price'
  else if (/\b(links?|website|url|buy now)\b|लिंक/.test(text)) intent = 'product_link'
  else if (/\b(material|fabric|made (?:of|from)|product details|brand name|what brand)\b/.test(text)) intent = 'product_details'
  else if (policies.length) intent = policies[0]
  else if (/\bhow much\b|\bkitn[aei]\b|कितने|कितना/.test(text)) intent = 'price'
  else if (/expensive|too much|mehenga|महंगा/.test(text)) intent = 'objection'
  else if (/\b(buy|order|purchase|lena|chahiye)\b|खरीद/.test(text)) intent = 'buying_interest'
  else if (size || color || shade || /\b(size|sizes|colou?rs?|shade)\b|साइज|रंग/.test(text)) intent = 'variant'
  else if (/\b(stock|available|availability|avail|mil jayega|milega|mil sakta)\b|उपलब्ध|मिलेगा/.test(text)) intent = 'availability'
  return { intent, size, color, shade, budget, policies }
}

function listSelection(input: SalesInput) {
  const last = input.hasMedia ? undefined : input.lastReply
  if (!last || (last.reason_code !== 'PRODUCT_CLARIFICATION' && last.action !== 'recommend')) return
  const ids = last.offered_ids ?? last.product_ids
  const text = lower(input.text)
  const index = [/\b(first|1st|pehla|pehli)\b|पहला/, /\b(second|2nd|dusra|doosra)\b|दूसरा/, /\b(third|3rd|teesra)\b|तीसरा/]
    .findIndex(pattern => pattern.test(text))
  const number = text.match(/^(?:option\s*)?([123])(?:[.!?]|\s+(?:please|pls|wala))?$/)?.[1]
  const id = ids[number ? Number(number) - 1 : index]
  if (!id) return
  return input.catalog.find(item => item.id === id && last.fact_references.includes(`${id}:${item.version}`))
}

export function productReference(text: string, products: readonly CatalogProduct[]) {
  const words = terms(text)
  const normalized = words.join(' ')
  return products.filter(product => text.includes(product.url) || words.includes(lower(product.sku)) ||
    (product.attributes.supplier_sku && words.includes(lower(product.attributes.supplier_sku))) ||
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
const canonicalSize = (value: string) => ({ 'extra small':'xs',small:'s',medium:'m',large:'l','extra large':'xl' } as Record<string,string>)[lower(value)] ?? lower(value)
const matchesVariant = (variant: Variant, query: SalesDecision['variant']) =>
  (!query?.size || canonicalSize(variant.size) === canonicalSize(query.size)) && (!query?.color || eq(variant.color, query.color)) &&
  (!query?.shade || eq(variant.shade, query.shade))

export function decide(input: SalesInput, understanding = understand(input), now = Date.now()): SalesDecision {
  const { size, color, shade, budget, policies = [] } = understanding
  let { intent } = understanding
  const mapped = input.catalog.filter(product => input.mapped.includes(product.id))
  const exact = productReference(input.text, mapped.length ? mapped : input.catalog)
  const last = input.hasMedia ? undefined : input.lastReply
  const selection = listSelection(input)
  const previous = input.hasMedia ? undefined : input.catalog.find(product => product.id === input.previous)
  const pending = last?.action === 'clarify' && ['PRODUCT_CLARIFICATION', 'VARIANT_CLARIFICATION'].includes(last.reason_code)
  const listed = last?.action === 'recommend' || last?.reason_code === 'PRODUCT_CLARIFICATION'
  const named = terms(input.text)
  const otherProduct = previous && input.catalog.some(product => product.id !== previous.id &&
    terms(product.name).some(word => word.length > 2 && named.includes(word) && !terms(previous.name).includes(word)))
  const chosen = mapped.length === 1 ? mapped[0] : exact.length === 1 ? exact[0] : mapped.length || exact.length ? undefined
    : selection ?? (listed || otherProduct ? undefined : previous)
  if (pending && chosen && (intent === 'unrelated' || intent === 'variant') && (exact.length || selection || size || color || shade)) {
    intent = last.intent
  } else if (intent === 'unrelated' && (selection || (chosen && input.directMessage &&
    [chosen.name, chosen.sku].some(value => eq(value, input.text))))) intent = 'product_link'
  const inherited = (pending || (selection && listed)) && chosen && (!last.product_ids.length || last.product_ids.includes(chosen.id))
    ? last.variant : previous && previous.id === chosen?.id ? input.priorVariant : undefined
  // A color in a full product title is not necessarily a variant request.
  const titleColor = chosen && !chosen.variants.length && exact.includes(chosen) && terms(chosen.name).includes(lower(color))
  const query = { ...inherited, ...(size ? { size } : {}), ...(color && !titleColor ? { color } : {}), ...(shade ? { shade } : {}) }
  const variantRequested = Boolean(query.size || query.color || query.shade)
  const language = input.knowledge.business.language
  const languageSample = pending && named.length <= 2 ? input.text + ' ' + last.reply_text : input.text
  const hi = language === 'hi' || (language === 'match' && /[\u0900-\u097f]/.test(languageSample))
  const hinglish = language === 'hinglish' || (language === 'match' && /\b(kitn[aei]|hai|hain|chahiye|milega|daam|kya|sasta|mein|wala|kaunsa|aap)\b/i.test(languageSample))
  const say = (en: string, roman: string, hindi: string) => hi ? hindi : hinglish ? roman : en
  const result = (action: SalesDecision['action'], reply: string, reason: string, products: CatalogProduct[] = [], refs?: string[]): SalesDecision => ({
    intent, action, product_ids: products.map(product => product.id),
    fact_references: refs ?? products.map(product => `${product.id}:${product.version}`),
    reply_text: reply, reason_code: reason,
    ...(variantRequested ? { variant: query } : {}),
  })
  if (intent === 'complaint') return result('handoff', '', 'MERCHANT_ASSISTANCE')
  if (/\b(what (?:do you|does (?:your|this) (?:shop|store)) (?:sell|offer)|about (?:you|your (?:brand|shop|store|business))|who are you)\b/i.test(input.text)) {
    const about = input.knowledge.policies.find(policy => policy.kind === 'about')
    if (about) return result('reply', about.text, 'APPROVED_POLICY', [], [`${about.id}:${about.version}`])
  }
  const faq = input.knowledge.policies.find(policy => policy.kind === 'faq' && policy.text.includes('\n') &&
    eq(policy.text.split('\n')[0].replace(/\?$/, ''), input.text.replace(/\?$/, '')))
  if (faq) return result('reply', faq.text.split('\n').slice(1).join('\n'), 'APPROVED_POLICY', [], [`${faq.id}:${faq.version}`])
  const policyIntent = ['delivery', 'return', 'payment'].includes(intent)
  if (policies.length || policyIntent) {
    const answers: string[] = []
    const refs: string[] = []
    for (const category of policies.length ? policies : [intent]) {
      const kinds = category === 'return' ? (/exchange|एक्सचेंज/i.test(input.text) ? ['exchange'] : ['return']) :
        category === 'delivery' ? (/shipping/i.test(input.text) ? ['shipping', 'delivery'] : ['delivery', 'shipping']) : ['payment']
      const fact = kinds.map(kind => input.knowledge.policies.find(p => p.kind === kind)).find(Boolean)
      if (!fact) return result('handoff', '', 'MISSING_POLICY')
      if (!answers.includes(fact.text)) answers.push(fact.text)
      refs.push(`${fact.id}:${fact.version}`)
    }
    if (policyIntent) return result('reply', answers.join('\n'), 'APPROVED_POLICY', [], refs)
    const product = decide(input, { ...understanding, policies: [] }, now)
    if (product.action === 'handoff' || product.action === 'no_reply') return product
    return { ...product, reply_text: [product.reply_text, ...answers].join('\n'), fact_references: [...product.fact_references, ...refs] }
  }
  if (input.directMessage && /^(?:hi+|hey+|hello+|namaste|नमस्ते|हेलो)[\s!.,👋🙏]*$/iu.test(input.text)) {
    return result('reply', say('Hi! What are you looking for today?', 'Hi! Aap kya dekhna chahenge?', 'नमस्ते! आप क्या देखना चाहेंगे?'), 'GREETING')
  }
  // A shopper may search for a category instead of referencing a particular
  // Reel. Offer only catalog items matching the actual words, never an
  // arbitrary item merely because it is in the same category.
  if (input.directMessage && !mapped.length && !chosen && (!last || last.reason_code === 'GREETING' || (last.reason_code === 'PRODUCT_CLARIFICATION' && !last.product_ids.length)) && ['unrelated','variant','buying_interest','availability'].includes(intent)
      && (/\b(looking for|show me|do you have|want|need|searching for)\b/i.test(input.text) || (last?.reason_code === 'GREETING' && named.length <= 5))) {
    const normalize = (word: string) => word === 'checked' || word === 'checks' ? 'check' : word.length > 4 && word.endsWith('s') ? word.slice(0,-1) : word
    const ignored = new Set(terms("i am im m i'm looking for show me do you have want need searching please some any a an the to in of with your shop store products product item items size sizes color colour medium small large extra wear available stock is are these those and or can could would like").map(normalize))
    const queryWords = [...new Set(terms(input.text).map(normalize).filter(word => word.length > 2 && !ignored.has(word)))]
    const matched = queryWords.length ? input.catalog.filter(product => {
      const title = terms(product.name + ' ' + product.category).map(normalize)
      const details = new Set(terms([product.name,product.category,product.description,...Object.values(product.attributes), ...product.variants.flatMap(v => [v.color,v.shade])].join(' ')).map(normalize))
      return queryWords.some(word => title.includes(word)) && queryWords.every(word => details.has(word))
    }) : []
    const options = matched.filter(product => fresh(product, now)).flatMap(product => {
      const variant = variantRequested ? product.variants.find(v => matchesVariant(v, query) && v.availability === 'in_stock') : undefined
      const price = variant?.price ?? product.price
      return (variantRequested ? variant : product.availability === 'in_stock') && price !== null
        ? [{ product, price, url: variant?.url ?? product.url }] : []
    }).slice(0,3)
    if (options.length) {
      intent = 'recommendation'
      return { ...result('recommend', [say('Here are some options:', 'Yeh kuch options hain:', 'ये कुछ विकल्प हैं:'),
        ...options.map(({product,price,url}) => `${product.name} - ${money(price,product.currency)}\n${url}`)].join('\n'),
        'VERIFIED_PRODUCT_OPTIONS', options.map(o => o.product)), offered_ids: options.map(o => o.product.id) }
    }
    if (matched.length) return result('handoff', '', 'NO_VERIFIED_MATCH')
    if (queryWords.length) return result('clarify', say('Could you tell me a little more about what you’re looking for?',
      'Aap thoda aur detail bata sakte hain?', 'आप थोड़ी और जानकारी बता सकते हैं?'), 'PRODUCT_CLARIFICATION')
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
  if (verified && intent === 'product_details') {
    const field = /brand/i.test(input.text) ? 'brand' : 'material'
    const detail = chosen.attributes[field]
    if (!detail || variantRequested) return result('handoff', '', 'MISSING_VERIFIED_FACT', [chosen])
    const label = field === 'brand' ? say('Brand', 'Brand', 'ब्रांड') : say('Material', 'Material', 'सामग्री')
    return result('reply', `${chosen.name} · ${label} — ${detail}\n${chosen.url}`, 'VERIFIED_ATTRIBUTE', [chosen])
  }
  const matching = verified ? chosen.variants.filter(variant => matchesVariant(variant, query)) : []
  if (verified && intent === 'variant' && !size && !color && !shade) {
    const field = /colou?r|रंग/i.test(input.text) ? 'color' : /shade/i.test(input.text) ? 'shade' : 'size'
    const filter = { ...query, [field]: undefined }
    const available = chosen.variants.filter(v => matchesVariant(v, filter) && v.availability === 'in_stock')
    const values = [...new Set(available.map(v => v[field]).filter(Boolean))]
    if (!values.length) return result('handoff', '', 'VARIANT_NOT_VERIFIED', [chosen])
    const list = values.slice(0, 15).join(', ')
    return result('clarify', say(`${chosen.name} — in stock: ${list}. Which ${field} would you like?`,
      `${chosen.name} mein ${list} available hain. Kaunsa chahiye?`, `${chosen.name} में ${list} उपलब्ध हैं। कौन सा चाहिए?`),
      'VARIANT_CLARIFICATION', [chosen])
  }
  if (verified && variantRequested && matching.length > 1 && intent !== 'recommendation' && intent !== 'objection') {
    for (const field of ['size', 'color', 'shade'] as const) {
      const choices = [...new Set(matching.map(variant => variant[field]).filter(Boolean))]
      if (query[field] || choices.length < 2) continue
      const options = choices.slice(0, 8).join(' / ')
      const label = { size: 'साइज़', color: 'रंग', shade: 'शेड' }[field]
      return result('clarify', say(`Which ${field} would you like for ${chosen.name}: ${options}?`,
        `${chosen.name} ke liye kaunsa ${field} chahiye: ${options}?`, `${chosen.name} के लिए कौन सा ${label} चाहिए: ${options}?`),
        'VARIANT_CLARIFICATION', [chosen])
    }
  }
  const selected = variantRequested && matching.length === 1 ? matching[0] : null
  const stock = selected?.availability ?? (variantRequested ? 'unknown' : chosen?.availability)
  const unavailable = verified && stock === 'out_of_stock'
  if (chosen && !verified) return result('handoff', '', 'CATALOG_FACTS_STALE', [chosen])
  if (intent === 'recommendation' || intent === 'objection' || unavailable) {
    if (mapped.length > 1 && !chosen) return clarification()
    const rankedProducts = ranked(input)
    const category = chosen?.category ?? rankedProducts[0]?.product.category
    const currency = chosen?.currency ?? (/₹|\binr\b|\brs\b/i.test(input.text) ? 'INR' : /\$/.test(input.text) ? null : undefined)
    if (budget !== null && (currency === null || (!currency && new Set(input.catalog.map(p => p.currency)).size > 1))) {
      return result('clarify', say('Which currency is your budget in?', 'Budget kis currency mein hai?', 'आपका बजट किस मुद्रा में है?'), 'BUDGET_CURRENCY')
    }
    const cheaper = intent === 'objection' || /\b(cheaper|sasta|sasti)\b|सस्ता/i.test(input.text)
    const ceiling = budget ?? (cheaper && verified ? selected?.price ?? chosen.price ?? -1 : Infinity)
    const withinBudget = (price: number) => cheaper && budget === null ? price < ceiling : price <= ceiling
    const style = chosen?.attributes.style
    const options = input.catalog.filter(product => product.id !== chosen?.id && fresh(product, now) &&
      (!category || eq(product.category, category)) && (!currency || product.currency === currency) &&
      (!style || eq(product.attributes.style ?? '', style)))
      .flatMap(product => {
        const variant = variantRequested ? product.variants.find(variant => matchesVariant(variant, query) && variant.availability === 'in_stock' && withinBudget(variant.price ?? product.price ?? Infinity)) : null
        const amount = variant?.price ?? product.price
        const url = variant?.url ?? product.url
        return (variantRequested ? variant : product.availability === 'in_stock') && amount !== null && withinBudget(amount) ? [{ product, amount, url }] : []
      }).sort((a, b) => a.amount - b.amount).slice(0, 3)
    const intro = unavailable ? say('That option is unavailable.', 'Woh option abhi available nahi hai.', 'वह विकल्प अभी उपलब्ध नहीं है।') : ''
    const proposals = options.map(({ product, amount, url }) => `${product.name} — ${money(amount, product.currency)}\n${url}`)
    const picked = [...(unavailable && chosen ? [chosen] : []), ...options.map(option => option.product)]
    if (proposals.length) return {
      ...result('recommend', [intro, ...proposals].filter(Boolean).join('\n'), 'VERIFIED_ALTERNATIVES', picked),
      offered_ids: options.map(option => option.product.id),
    }
    return result('reply', [intro, say('I couldn’t find a verified match. The shop can help.', 'Verified match nahi mila. Shop aapki help kar sakti hai.', 'कोई सत्यापित विकल्प नहीं मिला। दुकान आपकी मदद कर सकती है।')].filter(Boolean).join(' '), 'NO_VERIFIED_ALTERNATIVES', picked)
  }
  if (!chosen) return clarification()
  const amount = selected?.price ?? chosen.price
  const url = selected?.url ?? chosen.url
  if (variantRequested && (!selected || selected.availability === 'unknown')) return result('handoff', '', 'VARIANT_NOT_VERIFIED', [chosen])
  if (intent === 'price' && amount !== null) {
    if (/\b(stock|available|availability|avail)\b|उपलब्ध/i.test(input.text)) {
      if (stock !== 'in_stock') return result('handoff', '', 'MISSING_VERIFIED_FACT', [chosen])
      const formatted = money(amount, chosen.currency)
      return result('reply', say(`${chosen.name} is in stock for ${formatted}.`, `${chosen.name} stock mein hai, ${formatted} ka.`,
        `${chosen.name} स्टॉक में है। कीमत ${formatted} है।`) + '\n' + url, 'VERIFIED_PRICE', [chosen])
    }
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
