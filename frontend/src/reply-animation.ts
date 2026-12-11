export const REPLY_START_DELAY_MS = 2_000
export const MESSAGE_START_DELAY_MS = 2_000
export const REPLY_SETTLE_DELAY_MS = 700

export function getVisibleReply(reply: string, typedCharacters: number) {
  return reply.slice(0, typedCharacters)
}

export function getReplyTypingDelay(character: string) {
  if (/[.!?]/.test(character)) return 180
  if (/[,;:]/.test(character)) return 105
  if (/\s/.test(character)) return 45
  return 32
}
