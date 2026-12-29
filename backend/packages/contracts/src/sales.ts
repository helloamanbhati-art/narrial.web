export type PublishedAutomation = {
  id: string
  name: string
  trigger: { mode: 'exact' | 'contains' | 'starts_with' | 'any'; keywords: string[] }
  status: 'live' | 'paused' | 'blocked'
  publishedAt: string
  hits: number
  dailyHits: number[]
  replies: number
  clicks: number
  clickRate: number | null
}

export type Availability = 'in_stock' | 'out_of_stock' | 'unknown'
export type Variant = {
  sku: string
  size: string
  color: string
  shade: string
  price: number | null
  availability: Availability
  url: string | null
}
export type CatalogInput = {
  sku: string
  name: string
  category: string
  description: string
  currency: string
  price: number | null
  availability: Availability
  url: string
  images: string[]
  attributes: Record<string, string>
  variants: Variant[]
  source: string
}
export type CatalogProduct = CatalogInput & {
  id: string
  version: number
  verified_at: string | null
  archived_at: string | null
}
export type BusinessSettings = {
  language: 'match' | 'en' | 'hi' | 'hinglish'
  tone: string
  preferences: string
  handoff: string
  approvalRequired: boolean
}
export const policyKinds = ['shipping', 'delivery', 'return', 'exchange', 'payment', 'faq'] as const
export type PolicyKind = typeof policyKinds[number]
export type SalesIntent = 'price' | 'availability' | 'variant' | 'product_link' | 'recommendation' | 'delivery' | 'return' | 'payment' | 'objection' | 'buying_interest' | 'complaint' | 'unrelated'
export type SalesDecision = {
  intent: SalesIntent
  action: 'reply' | 'clarify' | 'recommend' | 'handoff' | 'no_reply'
  product_ids: string[]
  fact_references: string[]
  reply_text: string
  reason_code: string
  variant?: { size?: string; color?: string; shade?: string }
  evidence?: string
  model?: string
  media_mapping?: string[]
}
