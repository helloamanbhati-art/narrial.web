export type MessageActivity = {
  start: string
  directMessages: number
  linkOpens: number
}

export type InstagramContact = {
  id: string
  conversationId: string | null
  instagramId: string
  username: string | null
  firstSeenAt: string
  lastSeenAt: string
  comments: number
  directMessages: number
  linkOpens: number
  sourceKind: 'COMMENT' | 'DM' | null
  automationName: string | null
  mediaId: string | null
  mediaType: string | null
  caption: string | null
  permalink: string | null
}

export type InstagramMessage = {
  id: string
  kind: 'COMMENT' | 'DM' | 'HUMAN'
  body: string
  occurred_at: string
  state: string
  decision: SalesDecision | null
  deliveries: {
    delivery_type: string
    delivery: string
    error: string | null
    outbound: string
    sent_at: string | null
    attempts: number
    provider_reply_id: string | null
  }[]
}

export type PublishedAutomation = {
  id: string
  type: 'INCOMING_MESSAGE' | MediaAutomation['type']
  mediaId: string | null
  name: string
  trigger: { mode: 'exact' | 'contains' | 'starts_with' | 'any'; keywords: string[] }
  status: 'live' | 'paused' | 'blocked'
  publishedAt: string
  commentDelivery?: 'waiting' | 'unmatched' | 'queued' | 'failed' | 'sent' | 'unknown'
  chatDelivery?: 'waiting' | 'queued' | 'failed' | 'sent' | 'unknown'
  hits: number
  dailyHits: number[]
  replies: number
  clicks: number
  clickRate: number | null
}

export type CommentAutomation = {
  type: 'COMMENT_TO_DM'
  accountId: string
  name: string
  mediaSelectionMode: 'specific' | 'any'
  selectedMediaId: string | null
  keywordMode: 'keywords' | 'any'
  keywordMatch: 'contains' | 'exact'
  keywords: string[]
  publicReply: { enabled: boolean; mode: 'manual'; replies: string[] }
  delay: { enabled: boolean; duration: number; unit: 'seconds' | 'minutes' }
  directMessage: { enabled: boolean; text: string; buttons: { id: string; label: string; url: string }[] }
}

export type StoryAutomation = Omit<CommentAutomation, 'type' | 'directMessage'> & {
  type: 'STORY_REPLY'
  directMessage: CommentAutomation['directMessage'] & {
    quickReplies: string[]
    quickReplyActions: Record<string, string>
  }
}

export type MediaAutomation = CommentAutomation | StoryAutomation
export type SavedMediaAutomation = MediaAutomation & { id: string; version: number; publishedAt: string }

export type SavedCommentAutomation = CommentAutomation & { id: string; version: number; publishedAt: string }

export function matchesComment(comment: string, rule: Pick<CommentAutomation, 'keywords' | 'keywordMode' | 'keywordMatch'>) {
  const normalized = comment.trim().toLowerCase()
  if (!normalized) return false
  if (rule.keywordMode === 'any') return true
  return rule.keywords.some(raw => {
    const keyword = raw.trim().toLowerCase()
    if (!keyword) return false
    if (rule.keywordMatch === 'contains') return normalized.includes(keyword)
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`, 'u').test(normalized)
  })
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
export type WebsiteFact = {
  kind: PolicyKind | 'about'
  text: string
  url: string
}
export type WebsiteSnapshot = {
  observedAt: string
  products: CatalogInput[]
  facts: WebsiteFact[]
  warnings: string[]
  analysis: 'structured' | 'ai' | 'fallback'
  matches: { mediaId: string; accountId: string; mediaType: string; caption: string; sku: string }[]
}
export type WebsiteConnection = {
  scanId: string
  url: string
  stage: 'checking' | 'reading' | 'analyzing' | 'saving' | 'review' | 'connected' | 'failed'
  pages: number
  error: string | null
  snapshot: WebsiteSnapshot | null
  approved: { observedAt: string; products: number; facts: number; matches: number } | null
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
export type SalesIntent = 'price' | 'availability' | 'variant' | 'product_link' | 'product_details' | 'recommendation' | 'delivery' | 'return' | 'payment' | 'objection' | 'buying_interest' | 'complaint' | 'unrelated'
export type SalesDecision = {
  intent: SalesIntent
  action: 'reply' | 'clarify' | 'recommend' | 'handoff' | 'no_reply'
  product_ids: string[]
  /** IDs in the same order as the options shown to the shopper. */
  offered_ids?: string[]
  fact_references: string[]
  reply_text: string
  reason_code: string
  variant?: { size?: string; color?: string; shade?: string }
  evidence?: string
  model?: string
  media_mapping?: string[]
}
