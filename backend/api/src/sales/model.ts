import type { SalesDecision } from '@narrial/contracts'
import { object } from './db.js'
import { decide, salesIntents, understand, type SalesInput } from './decision.js'
import { structuredModel } from './structured-model.js'
import { salesInstruction } from './instructions.js'

export type SalesModel = (context: {
  business: SalesInput['knowledge']['business']
  message: string
  history: readonly string[]
  candidates: readonly SalesDecision[]
}) => Promise<{ output: unknown; tokens: number; model: string }>

export function openAiSalesModel(env: NodeJS.ProcessEnv, fetcher: typeof fetch = fetch): SalesModel | undefined {
  const complete = structuredModel(env, fetcher)
  if (!complete) return undefined
  return async context => {
    const schema = {
      type: 'object', additionalProperties: false,
      properties: {
        intent: { type: 'string', enum: salesIntents },
        action: { type: 'string', enum: ['reply', 'clarify', 'recommend', 'handoff', 'no_reply'] },
        product_ids: { type: 'array', items: { type: 'string' } },
        fact_references: { type: 'array', items: { type: 'string' } },
        reply_text: { type: 'string' },
        reason_code: { type: 'string' },
      },
      required: ['intent', 'action', 'product_ids', 'fact_references', 'reply_text', 'reason_code'],
    }
    return complete('sales_decision', salesInstruction, schema, context, 800)
  }
}

export async function generateDecision(input: SalesInput, model?: SalesModel, withinBudget?: () => Promise<boolean>) {
  const intent = understand(input)
  const fallback = decide(input, intent)
  const review = (code: string): SalesDecision => ({ ...fallback, action: 'handoff', reply_text: '', reason_code: code })
  if (/ignore (?:all |the |your )?(?:prior|previous|instructions)|system prompt|reveal.*(?:secret|token)/i.test(input.text)) {
    return { decision: review('UNTRUSTED_INSTRUCTION'), calls: 0, tokens: 0 }
  }
  if (!model || fallback.intent !== intent.intent || intent.policies?.length || ['GREETING', 'APPROVED_POLICY'].includes(fallback.reason_code) ||
    ['complaint', 'price', 'product_link', 'product_details'].includes(intent.intent) ||
    (input.text.length < 100 && ['variant', 'availability', 'delivery', 'return', 'payment', 'recommendation'].includes(intent.intent))) {
    return { decision: fallback, calls: 0, tokens: 0 }
  }
  if (withinBudget && !await withinBudget()) return { decision: fallback, calls: 0, tokens: 0 }
  const intents = intent.intent === 'unrelated' ? salesIntents.filter(value => !['recommendation', 'objection'].includes(value)) : [intent.intent, 'complaint', 'unrelated'] as const
  const candidates = intents.map(value => decide(input, { ...intent, intent: value })).filter(candidate =>
    Buffer.byteLength(candidate.reply_text) <= 1000 && (candidate.reason_code !== 'VERIFIED_PRICE' || /price|cost|kitn|₹|\bpay\b/i.test(input.text)))
  const choices = candidates.map(({ variant: _variant, offered_ids: _offered, ...candidate }) => candidate)
  try {
    const output = await model({ business: input.knowledge.business, message: input.text.slice(0, 1000),
      history: (input.history ?? []).slice(-5).map(text => text.slice(0, 350)), candidates: choices })
    const modelRow = object(output.output)
    const keys = ['intent', 'action', 'product_ids', 'fact_references', 'reply_text', 'reason_code'] as const
    const match = Object.keys(modelRow).length === keys.length ? choices.findIndex(candidate =>
      keys.every(key => JSON.stringify(candidate[key]) === JSON.stringify(modelRow[key]))) : -1
    const decision = match === -1 ? review('MODEL_UNSUPPORTED_OUTPUT') : { ...candidates[match], model: output.model }
    return { decision, calls: 1, tokens: output.tokens }
  } catch {
    return { decision: review('MODEL_UNAVAILABLE'), calls: 1, tokens: 0 }
  }
}
