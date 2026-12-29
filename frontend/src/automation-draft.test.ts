import { describe, expect, it, vi } from 'vitest'
import {
  commentMatchesDraft,
  createAutomationDraft,
  draftHistoryReducer,
  loadAutomationDraft,
  persistAutomationDraft,
  toggleDirectMessage,
  validateAutomationDraft,
} from './automation-draft'

describe('comment-to-DM automation draft', () => {
  it('matches keywords case-insensitively with contains and exact-word rules', () => {
    const draft = createAutomationDraft('workspace')
    expect(commentMatchesDraft('Please send the PRICE', draft)).toBe(true)
    expect(commentMatchesDraft('Is it priceless?', { ...draft, keywordMatch: 'exact' })).toBe(false)
    expect(commentMatchesDraft('What is the price?', { ...draft, keywordMatch: 'exact' })).toBe(true)
    expect(commentMatchesDraft('Send C++ info!', { ...draft, keywords: ['c++ info'], keywordMatch: 'exact' })).toBe(true)
    expect(commentMatchesDraft('Send C info!', { ...draft, keywords: ['c++ info'], keywordMatch: 'exact' })).toBe(false)
  })

  it('removes the default promise of a DM for public-only replies and keeps custom replies', () => {
    const draft = createAutomationDraft('workspace')
    draft.publicReply.replies.push('Welcome!')
    const updated = toggleDirectMessage(draft, false)
    expect(updated.directMessage.enabled).toBe(false)
    expect(updated.publicReply.replies).toEqual(['Thanks for your interest!', 'Welcome!'])
    expect(validateAutomationDraft({ ...updated, mediaSelectionMode: 'any' }, true)).toEqual([])
  })

  it('requires connected media, keywords and a valid response before publishing', () => {
    const draft = createAutomationDraft('workspace')
    const issues = validateAutomationDraft({
      ...draft,
      keywords: [],
      directMessage: { ...draft.directMessage, text: '' },
    }, false)
    expect(issues).toEqual(expect.arrayContaining([
      'Connect or reauthorize Instagram before publishing.',
      'Select a post or Reel.',
      'Add at least one trigger keyword.',
      'Add a direct message.',
    ]))
  })

  it('supports bounded undo and redo history', () => {
    const initial = createAutomationDraft('workspace')
    const edited = { ...initial, name: 'Edited' }
    const changed = draftHistoryReducer({ past: [], present: initial, future: [] }, { type: 'replace', draft: edited })
    const undone = draftHistoryReducer(changed, { type: 'undo' })
    expect(undone.present.name).toBe(initial.name)
    expect(draftHistoryReducer(undone, { type: 'redo' }).present.name).toBe('Edited')
  })
})

describe('Story Reply automation draft', () => {
  it('restores a story selection and keeps the existing comment draft separate', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) } })
    try {
      const comment = createAutomationDraft('workspace')
      const story = { ...createAutomationDraft('workspace', 'STORY_REPLY'), selectedMediaId: 'story-1', accountId: 'account-1' }
      persistAutomationDraft('workspace', comment)
      persistAutomationDraft('workspace', story)
      expect(loadAutomationDraft('workspace', 'STORY_REPLY')).toEqual(story)
      expect(loadAutomationDraft('workspace')).toEqual(comment)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('requires messaging permission and an active story only in specific-story mode', () => {
    const draft = { ...createAutomationDraft('workspace', 'STORY_REPLY'), selectedMediaId: 'story-1', accountId: 'account-1' }
    const context = { accountId: 'account-1', scopes: ['instagram_basic'], storyAvailable: false }
    expect(validateAutomationDraft(draft, true, context)).toEqual([
      'Grant Instagram media and messaging permissions.',
      'Select an active story.',
    ])
    expect(validateAutomationDraft({ ...draft, mediaSelectionMode: 'any' }, true, {
      ...context, scopes: [...context.scopes, 'instagram_manage_messages'],
    })).toEqual([])
  })
})
