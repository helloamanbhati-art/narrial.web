export type ChatAutomationStatus = 'DRAFT' | 'PUBLISHED' | 'PAUSED'
export type ChatTriggerMode = 'exact' | 'contains' | 'starts_with' | 'any'
export type ChatStepType = 'text' | 'image' | 'quick_reply' | 'website' | 'condition' | 'delay' | 'ai' | 'handoff' | 'end'
export type ChatChoiceAction = 'next_step' | 'website' | 'automation' | 'handoff'

export type ChatChoice = {
  id: string
  label: string
  action: ChatChoiceAction
  target: string | null
}

export type ChatStep = {
  id: string
  type: ChatStepType
  text: string
  choices: ChatChoice[]
}

export type ChatAutomationDraft = {
  id: string | null
  version: number
  name: string
  status: ChatAutomationStatus
  accountId: string | null
  trigger: {
    mode: ChatTriggerMode
    keywords: string[]
    caseInsensitive: boolean
  }
  steps: ChatStep[]
  createdAt: string | null
  updatedAt: string | null
  publishedAt: string | null
}

export type ChatValidationIssue = { field: string; message: string }
export type PreviewProfile = { firstName?: string; username?: string; businessName?: string }

const defaultMessage = 'Hey! 👋 Thanks for reaching out. How can we help you today?'

function identifier(prefix: string) {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function createChatAutomationDraft(accountId: string | null): ChatAutomationDraft {
  return {
    id: null,
    version: 0,
    name: 'Instagram welcome chat',
    status: 'DRAFT',
    accountId,
    trigger: { mode: 'exact', keywords: ['Hi'], caseInsensitive: true },
    steps: [{ id: identifier('step'), type: 'text', text: defaultMessage, choices: [] }],
    createdAt: null,
    updatedAt: null,
    publishedAt: null,
  }
}

export function addKeywords(existing: string[], input: string): string[] {
  const seen = new Set(existing.map(value => value.toLocaleLowerCase()))
  const result = [...existing]
  for (const keyword of input.split(',').map(value => value.trim()).filter(Boolean)) {
    const key = keyword.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(keyword.slice(0, 80))
  }
  return result.slice(0, 50)
}

export function matchesChatTrigger(message: string, trigger: ChatAutomationDraft['trigger']): boolean {
  const input = message.trim()
  if (!input) return false
  if (trigger.mode === 'any') return true
  const normalize = (value: string) => trigger.caseInsensitive ? value.toLocaleLowerCase() : value
  const candidate = normalize(input)
  return trigger.keywords.some(keyword => {
    const expected = normalize(keyword.trim())
    if (!expected) return false
    if (trigger.mode === 'exact') return candidate === expected
    if (trigger.mode === 'starts_with') return candidate.startsWith(expected)
    return candidate.includes(expected)
  })
}

export function resolveVariables(text: string, profile: PreviewProfile): string {
  const values: Record<string, string> = {
    first_name: profile.firstName?.trim() || 'there',
    username: profile.username?.trim() ? `@${profile.username.trim().replace(/^@/, '')}` : 'there',
    business_name: profile.businessName?.trim() || 'our team',
  }
  return text.replace(/{{\s*(first_name|username|business_name)\s*}}/g, (_, key: string) => values[key])
}

function isSafePublicUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return false
    const host = url.hostname.toLocaleLowerCase()
    return host !== 'localhost' && host !== '0.0.0.0' && host !== '::1' && host !== '127.0.0.1'
      && !/^10\./.test(host) && !/^192\.168\./.test(host) && !/^172\.(1[6-9]|2\d|3[01])\./.test(host)
  } catch { return false }
}

export function validateChatAutomation(draft: ChatAutomationDraft): ChatValidationIssue[] {
  const issues: ChatValidationIssue[] = []
  if (!draft.name.trim()) issues.push({ field: 'name', message: 'Name this automation.' })
  if (!draft.accountId) issues.push({ field: 'accountId', message: 'Connect and select an Instagram account.' })
  if (draft.trigger.mode !== 'any' && !draft.trigger.keywords.length) issues.push({ field: 'trigger.keywords', message: 'Add at least one trigger keyword.' })
  if (!draft.steps.length) issues.push({ field: 'steps', message: 'Add at least one executable step.' })
  const ids = new Set(draft.steps.map(step => step.id))
  draft.steps.forEach((step, stepIndex) => {
    if (step.type === 'text' && !step.text.trim()) issues.push({ field: `steps.${stepIndex}.text`, message: `Message ${stepIndex + 1} cannot be empty.` })
    if (new TextEncoder().encode(step.text).length > 1000) issues.push({ field: `steps.${stepIndex}.text`, message: `Message ${stepIndex + 1} is longer than 1,000 bytes.` })
    if (step.choices.length > 13) issues.push({ field: `steps.${stepIndex}.choices`, message: 'Instagram supports at most 13 quick replies.' })
    step.choices.forEach((choice, choiceIndex) => {
      const field = `steps.${stepIndex}.choices.${choiceIndex}`
      if (!choice.label.trim()) issues.push({ field: `${field}.label`, message: 'Choice labels cannot be empty.' })
      if (choice.label.length > 20) issues.push({ field: `${field}.label`, message: 'Choice labels must be 20 characters or fewer.' })
      if (choice.action === 'next_step' && (!choice.target || !ids.has(choice.target) || choice.target === step.id)) {
        issues.push({ field: `${field}.target`, message: 'Choose a different, valid next step.' })
      }
      if (choice.action === 'website' && (!choice.target || !isSafePublicUrl(choice.target))) {
        issues.push({ field: `${field}.target`, message: 'Use a public HTTPS website address.' })
      }
      if (choice.action === 'automation') issues.push({ field: `${field}.action`, message: 'Triggering another automation is not executable yet.' })
    })
  })
  return issues
}

export function runChatPreview(draft: ChatAutomationDraft, customerMessage: string, profile: PreviewProfile, choiceId?: string) {
  const messages: { sender: 'customer' | 'business'; text: string; stepId?: string }[] = [{ sender: 'customer', text: customerMessage }]
  if (!matchesChatTrigger(customerMessage, draft.trigger)) return { matched: false, messages, choices: [] as ChatChoice[] }
  let step = draft.steps[0]
  if (!step) return { matched: true, messages, choices: [] as ChatChoice[] }
  messages.push({ sender: 'business', text: resolveVariables(step.text, profile), stepId: step.id })
  if (choiceId) {
    const choice = step.choices.find(item => item.id === choiceId)
    if (choice) {
      messages.push({ sender: 'customer', text: choice.label })
      if (choice.action === 'next_step') {
        const next = draft.steps.find(item => item.id === choice.target)
        if (next) {
          step = next
          messages.push({ sender: 'business', text: resolveVariables(next.text, profile), stepId: next.id })
        }
      } else if (choice.action === 'handoff') {
        messages.push({ sender: 'business', text: 'A member of our team will join the conversation shortly.' })
      } else if (choice.action === 'website' && choice.target) {
        messages.push({ sender: 'business', text: choice.target })
      }
    }
  }
  return { matched: true, messages, choices: step.choices }
}

export function duplicateStep(step: ChatStep): ChatStep {
  return { ...step, id: identifier('step'), choices: step.choices.map(choice => ({ ...choice, id: identifier('choice') })) }
}

export function newChoice(): ChatChoice {
  return { id: identifier('choice'), label: '', action: 'next_step', target: null }
}

export function newTextStep(): ChatStep {
  return { id: identifier('step'), type: 'text', text: '', choices: [] }
}
