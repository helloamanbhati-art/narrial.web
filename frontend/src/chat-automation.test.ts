import { describe, expect, it } from 'vitest'
import {
  addKeywords,
  createChatAutomationDraft,
  matchesChatTrigger,
  resolveVariables,
  runChatPreview,
  validateChatAutomation,
} from './chat-automation'

describe('chat automation model', () => {
  it('normalizes comma separated keywords and rejects duplicates', () => {
    expect(addKeywords(['Hi'], ' hello, HI, price ,, ')).toEqual(['Hi', 'hello', 'price'])
  })

  it('supports exact, contains, starts-with, case-sensitive and catch-all triggers', () => {
    const draft = createChatAutomationDraft('account-1')
    draft.trigger.keywords = ['Price']
    expect(matchesChatTrigger('price', draft.trigger)).toBe(true)
    draft.trigger.mode = 'contains'
    expect(matchesChatTrigger('Can I see the PRICE?', draft.trigger)).toBe(true)
    draft.trigger.mode = 'starts_with'
    expect(matchesChatTrigger('price please', draft.trigger)).toBe(true)
    draft.trigger.caseInsensitive = false
    expect(matchesChatTrigger('price please', draft.trigger)).toBe(false)
    draft.trigger.mode = 'any'
    expect(matchesChatTrigger('anything at all', draft.trigger)).toBe(true)
  })

  it('validates publish requirements and unsafe choice destinations', () => {
    const draft = createChatAutomationDraft(null)
    draft.steps[0].choices.push({ id: 'choice-1', label: 'Open site', action: 'website', target: 'http://127.0.0.1/private' })
    expect(validateChatAutomation(draft)).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'accountId' }),
      expect.objectContaining({ field: 'steps.0.choices.0.target' }),
    ]))
  })

  it('resolves personalization safely and follows a configured choice', () => {
    const draft = createChatAutomationDraft('account-1')
    draft.steps[0].text = 'Hi {{first_name}} from {{business_name}}!'
    draft.steps[0].choices = [{ id: 'choice-1', label: 'Details', action: 'next_step', target: 'step-2' }]
    draft.steps.push({ id: 'step-2', type: 'text', text: 'Here are the details, {{username}}.', choices: [] })
    expect(resolveVariables(draft.steps[0].text, {})).toBe('Hi there from our team!')
    expect(runChatPreview(draft, 'hi', { firstName: 'Maya', businessName: 'Narrial', username: 'maya' }).messages[1].text)
      .toBe('Hi Maya from Narrial!')
    expect(runChatPreview(draft, 'hi', { username: 'maya' }, 'choice-1').messages.at(-1)?.text)
      .toBe('Here are the details, @maya.')
  })
})
