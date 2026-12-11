export type BroadcastStage = 'idle' | 'drop-detected' | 'preparing' | 'broadcasting' | 'sent' | 'question-received' | 'replying' | 'answered'

export const broadcastStages: BroadcastStage[] = ['idle', 'drop-detected', 'preparing', 'broadcasting', 'sent', 'question-received', 'replying', 'answered']

export const broadcastStageDuration: Record<BroadcastStage, number> = {
  idle: 900,
  'drop-detected': 1500,
  preparing: 1300,
  broadcasting: 1800,
  sent: 1700,
  'question-received': 1700,
  replying: 2100,
  answered: 2400,
}

export function nextBroadcastStage(stage: BroadcastStage): BroadcastStage {
  return broadcastStages[(broadcastStages.indexOf(stage) + 1) % broadcastStages.length]
}

export function broadcastAnnouncement(stage: BroadcastStage, customerCount: number): string {
  const announcements: Partial<Record<BroadcastStage, string>> = {
    'drop-detected': 'A new website drop was detected.',
    preparing: 'Narrial is preparing the product announcement.',
    broadcasting: `Sending the new drop to ${customerCount} existing customers.`,
    sent: `The new drop was sent to all ${customerCount} existing customers.`,
    'question-received': 'A customer asked a follow-up question.',
    replying: 'Narrial is writing an accurate reply.',
    answered: 'The customer question was answered automatically.',
  }
  return announcements[stage] ?? ''
}
