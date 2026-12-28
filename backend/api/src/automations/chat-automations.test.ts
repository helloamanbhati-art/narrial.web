import { describe, expect, it } from 'vitest'
import { parseChatAutomationConfig, simulateChatAutomation } from './chat-automations.js'

const valid = {
  name: 'Welcome chat', accountId: '17841400000000001',
  trigger: { mode: 'exact', keywords: ['Hi'], caseInsensitive: true },
  steps: [{ id: 'welcome', type: 'text', text: 'Hi {{first_name}}!', choices: [
    { id: 'details', label: 'Details', action: 'next_step', target: 'details-step' },
  ] }, { id: 'details-step', type: 'text', text: 'Here are the details.', choices: [] }],
}

describe('chat automation server validation', () => {
  it('accepts a valid flow and rejects duplicate keywords and unsafe URLs', () => {
    expect(parseChatAutomationConfig(valid)).toMatchObject({ name: 'Welcome chat' })
    expect(() => parseChatAutomationConfig({ ...valid, trigger: { ...valid.trigger, keywords: ['Hi', 'hi'] } })).toThrow('duplicate')
    expect(() => parseChatAutomationConfig({ ...valid, steps: [{ ...valid.steps[0], choices: [
      { id: 'site', label: 'Website', action: 'website', target: 'http://127.0.0.1/admin' },
    ] }] })).toThrow('public HTTPS')
  })

  it('simulates without side effects and resolves variables with fallbacks', () => {
    expect(simulateChatAutomation(valid, { message: 'hi', profile: { firstName: 'Asha' } })).toMatchObject({
      matched: true,
      messages: [{ stepId: 'welcome', text: 'Hi Asha!' }],
    })
    expect(simulateChatAutomation(valid, { message: 'other', profile: {} })).toMatchObject({ matched: false, messages: [] })
  })
})
