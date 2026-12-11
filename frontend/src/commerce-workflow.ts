export type CommerceStage =
  | 'idle'
  | 'photo-received'
  | 'request-received'
  | 'searching-instagram'
  | 'searching-website'
  | 'variants-ready'
  | 'variant-selected'
  | 'product-found'
  | 'complete'

export const commerceStages: CommerceStage[] = [
  'idle',
  'photo-received',
  'request-received',
  'searching-instagram',
  'searching-website',
  'variants-ready',
  'variant-selected',
  'product-found',
  'complete',
]

export const commerceStageDuration: Record<CommerceStage, number> = {
  idle: 900,
  'photo-received': 1100,
  'request-received': 1500,
  'searching-instagram': 1400,
  'searching-website': 1400,
  'variants-ready': 2100,
  'variant-selected': 1200,
  'product-found': 2600,
  complete: 2200,
}

export function nextCommerceStage(stage: CommerceStage): CommerceStage {
  return commerceStages[(commerceStages.indexOf(stage) + 1) % commerceStages.length]
}

export function commerceAnnouncement(stage: CommerceStage): string {
  const announcements: Partial<Record<CommerceStage, string>> = {
    'photo-received': 'Customer product photo received.',
    'request-received': 'Customer asked to see this product in other colours.',
    'searching-instagram': 'Searching the brand Instagram for matching variants.',
    'searching-website': 'Searching the brand website catalogue for matching variants.',
    'variants-ready': 'Four colour variants found.',
    'variant-selected': 'Customer selected the blue variant.',
    'product-found': 'Exact product page found. Ready to buy.',
    complete: 'Narrial turned a product question into a buying opportunity.',
  }
  return announcements[stage] ?? ''
}
