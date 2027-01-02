import { matchesComment, type SavedMediaAutomation } from '../../backend/packages/contracts/src/sales'

export type MediaSelectionMode = 'specific' | 'any' | 'next'
export type KeywordMode = 'keywords' | 'any'
export type KeywordMatch = 'contains' | 'exact'
export type ReplyMode = 'manual' | 'ai'
export type AutomationType = 'COMMENT_TO_DM' | 'STORY_REPLY'
export type PreviewTab = 'post' | 'comments' | 'story' | 'dm'

export type AutomationDraft = {
  id: string
  publicationId?: string
  version?: number
  type: AutomationType
  accountId: string | null
  name: string
  status: 'draft' | 'published'
  mediaSelectionMode: MediaSelectionMode
  selectedMediaId: string | null
  keywordMode: KeywordMode
  keywordMatch: KeywordMatch
  keywords: string[]
  publicReply: {
    enabled: boolean
    mode: ReplyMode
    replies: string[]
    instructions: string
    tone: 'friendly' | 'concise' | 'professional'
    examples: string
  }
  delay: { enabled: boolean; duration: number; unit: 'seconds' | 'minutes' }
  directMessage: {
    enabled: boolean
    text: string
    buttons: { id: string; label: string; url: string }[]
    quickReplies: string[]
    quickReplyActions?: Record<string, string>
  }
  steps: { id: string; text: string }[]
  updatedAt: string
}

export type DraftHistory = { past: AutomationDraft[]; present: AutomationDraft; future: AutomationDraft[] }
export type DraftAction =
  | { type: 'replace'; draft: AutomationDraft; track?: boolean }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'restore'; draft: AutomationDraft }

const defaultPublicReply = 'Thanks for your interest — check your DMs.'

export function toggleDirectMessage(draft: AutomationDraft, enabled: boolean): AutomationDraft {
  const replies = draft.publicReply.replies.map(reply =>
    !enabled && reply === defaultPublicReply ? 'Thanks for your interest!' : reply)
  return { ...draft, publicReply: { ...draft.publicReply, replies }, directMessage: { ...draft.directMessage, enabled } }
}

export function createAutomationDraft(workspaceId: string, type: AutomationType = 'COMMENT_TO_DM'): AutomationDraft {
  const story = type === 'STORY_REPLY'
  return {
    id: `${draftKind(type)}-${workspaceId}`,
    publicationId: crypto.randomUUID(),
    type,
    accountId: null,
    name: story ? 'Story reply automation' : 'Instagram comment replies',
    status: 'draft',
    mediaSelectionMode: 'specific',
    selectedMediaId: null,
    keywordMode: 'keywords',
    keywordMatch: 'contains',
    keywords: ['price', 'link'],
    publicReply: {
      enabled: !story,
      mode: 'manual',
      replies: [defaultPublicReply],
      instructions: '',
      tone: 'friendly',
      examples: '',
    },
    delay: { enabled: false, duration: 5, unit: 'seconds' },
    directMessage: {
      enabled: true,
      text: story ? 'Hey! Thanks for replying to our story. How can we help you today?'
        : 'Hey! Thanks for your interest. Here are the details you requested.',
      buttons: [],
      quickReplies: [],
    },
    steps: [],
    updatedAt: new Date().toISOString(),
  }
}

const draftKind = (type: AutomationType) => type === 'STORY_REPLY' ? 'story-reply' : 'comment-to-dm'
const storageKey = (workspaceId: string, type: AutomationType) => `narrial:${draftKind(type)}:${workspaceId}`

export function loadAutomationDraft(workspaceId: string, type: AutomationType = 'COMMENT_TO_DM', publication?: SavedMediaAutomation): AutomationDraft {
  const fallback = createAutomationDraft(workspaceId, type)
  if (publication) {
    const { id, publishedAt, ...config } = publication
    Object.assign(fallback, { ...config, publicationId: id, updatedAt: publishedAt,
      publicReply: { ...fallback.publicReply, ...config.publicReply },
      directMessage: { ...fallback.directMessage, ...config.directMessage } })
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(draftKey(workspaceId, fallback))
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<AutomationDraft>
    if (saved.id !== fallback.id || typeof saved.name !== 'string' || saved.version !== fallback.version) return fallback
    return {
      ...fallback,
      ...saved,
      publicationId: publication?.id ?? saved.publicationId ?? fallback.publicationId,
      type,
      publicReply: { ...fallback.publicReply, ...saved.publicReply },
      delay: { ...fallback.delay, ...saved.delay },
      directMessage: { ...fallback.directMessage, ...saved.directMessage },
    }
  } catch {
    return fallback
  }
}

function draftKey(workspaceId: string, draft: AutomationDraft) {
  return storageKey(workspaceId, draft.type) + (draft.version ? `:${draft.publicationId}` : '')
}

export function readSavedStoryDraft(workspaceId: string, accountId: string): AutomationDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(storageKey(workspaceId, 'STORY_REPLY'))
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<AutomationDraft>
    if (saved.type !== 'STORY_REPLY' || saved.id !== `story-reply-${workspaceId}` ||
        saved.accountId !== accountId || saved.status !== 'draft' || typeof saved.name !== 'string' ||
        (saved.mediaSelectionMode !== 'specific' && saved.mediaSelectionMode !== 'any')) return null
    return loadAutomationDraft(workspaceId, 'STORY_REPLY')
  } catch { return null }
}

export function persistAutomationDraft(workspaceId: string, draft: AutomationDraft) {
  window.localStorage.setItem(draftKey(workspaceId, draft), JSON.stringify(draft))
}

export function clearPublishedDraft(workspaceId: string, draft: AutomationDraft) {
  window.localStorage.removeItem(draftKey(workspaceId, draft))
}

export function draftHistoryReducer(state: DraftHistory, action: DraftAction): DraftHistory {
  if (action.type === 'restore') return { past: [], present: action.draft, future: [] }
  if (action.type === 'undo') {
    const previous = state.past.at(-1)
    if (!previous) return state
    return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] }
  }
  if (action.type === 'redo') {
    const next = state.future[0]
    if (!next) return state
    return { past: [...state.past, state.present].slice(-50), present: next, future: state.future.slice(1) }
  }
  if (action.draft === state.present) return state
  return action.track === false
    ? { ...state, present: action.draft }
    : { past: [...state.past, state.present].slice(-50), present: action.draft, future: [] }
}

export function commentMatchesDraft(comment: string, draft: AutomationDraft) {
  return matchesComment(comment, draft)
}

export function validateAutomationDraft(draft: AutomationDraft, connected: boolean, storyContext?: {
  accountId: string | null
  scopes: readonly string[]
  storyAvailable: boolean
}): string[] {
  const issues: string[] = []
  const story = draft.type === 'STORY_REPLY'
  if (!connected) issues.push('Connect or reauthorize Instagram before publishing.')
  if (story && connected && !['instagram_basic', 'instagram_manage_messages'].every(scope => storyContext?.scopes.includes(scope))) {
    issues.push('Grant Instagram media and messaging permissions.')
  }
  if (connected && draft.accountId && draft.accountId !== storyContext?.accountId) {
    issues.push(story
      ? 'Choose a story selection mode for the currently connected account.'
      : 'Choose a post or Reel from the currently connected account.')
  }
  if (draft.mediaSelectionMode === 'specific' && (!draft.selectedMediaId || (story && !storyContext?.storyAvailable))) {
    issues.push(story ? 'Select an active story.' : 'Select a post or Reel.')
  }
  if (story && draft.mediaSelectionMode === 'next') issues.push('Choose a specific story or any story.')
  if (draft.keywordMode === 'keywords' && !draft.keywords.length) issues.push('Add at least one trigger keyword.')
  if (!story && draft.publicReply.enabled && draft.publicReply.mode === 'manual' && !draft.publicReply.replies.some(value => value.trim())) issues.push('Add a public reply.')
  if (!story && draft.publicReply.enabled && draft.publicReply.mode === 'ai') issues.push('Choose a manual public reply before publishing.')
  if (story && draft.steps.length) issues.push('Move draft steps to quick reply follow-ups or remove them before publishing.')
  if (story && draft.directMessage.quickReplies.some(label => !draft.directMessage.quickReplyActions?.[`reply:${label}`]?.trim())) {
    issues.push('Write a follow-up for each quick reply or remove unused choices.')
  }
  if (!draft.name.trim()) issues.push('Name this automation.')
  if (!story && draft.mediaSelectionMode === 'next') issues.push('Choose a specific post or all posts.')
  if (!story && !draft.directMessage.enabled && !draft.publicReply.enabled) issues.push('Enable a public reply or a direct message.')
  if (!story && draft.steps.length) issues.push('Remove extra steps. A comment supports one private message.')
  if (!story && draft.directMessage.enabled && draft.directMessage.quickReplies.length) issues.push('Remove quick replies before publishing.')
  if (draft.directMessage.enabled) {
    if (!draft.directMessage.text.trim()) issues.push('Add a direct message.')
    if (new TextEncoder().encode(draft.directMessage.text).length > 1_000) issues.push('Keep the direct message within 1,000 bytes.')
  }
  if (draft.delay.enabled && (!Number.isInteger(draft.delay.duration) || draft.delay.duration < 1 || draft.delay.duration > (draft.delay.unit === 'seconds' ? 900 : 15))) issues.push('Choose a delay between 1 second and 15 minutes.')
  return issues
}
