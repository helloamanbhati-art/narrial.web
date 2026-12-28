export type MediaSelectionMode = 'specific' | 'any' | 'next'
export type KeywordMode = 'keywords' | 'any'
export type KeywordMatch = 'contains' | 'exact'
export type ReplyMode = 'manual' | 'ai'
export type AutomationType = 'COMMENT_TO_DM' | 'STORY_REPLY'
export type PreviewTab = 'post' | 'comments' | 'story' | 'dm'

export type AutomationDraft = {
  id: string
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

export function createAutomationDraft(workspaceId: string, type: AutomationType = 'COMMENT_TO_DM'): AutomationDraft {
  const story = type === 'STORY_REPLY'
  return {
    id: `${draftKind(type)}-${workspaceId}`,
    type,
    accountId: null,
    name: story ? 'Story reply automation' : 'Comment to DM automation',
    status: 'draft',
    mediaSelectionMode: 'specific',
    selectedMediaId: null,
    keywordMode: 'keywords',
    keywordMatch: 'contains',
    keywords: ['price', 'link'],
    publicReply: {
      enabled: !story,
      mode: 'manual',
      replies: ['Thanks for your interest — check your DMs.'],
      instructions: '',
      tone: 'friendly',
      examples: '',
    },
    delay: { enabled: false, duration: 5, unit: 'seconds' },
    directMessage: {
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

export function loadAutomationDraft(workspaceId: string, type: AutomationType = 'COMMENT_TO_DM'): AutomationDraft {
  const fallback = createAutomationDraft(workspaceId, type)
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(storageKey(workspaceId, type))
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<AutomationDraft>
    if (saved.id !== fallback.id || typeof saved.name !== 'string') return fallback
    return {
      ...fallback,
      ...saved,
      type,
      publicReply: { ...fallback.publicReply, ...saved.publicReply },
      delay: { ...fallback.delay, ...saved.delay },
      directMessage: { ...fallback.directMessage, ...saved.directMessage },
    }
  } catch {
    return fallback
  }
}

export function persistAutomationDraft(workspaceId: string, draft: AutomationDraft) {
  window.localStorage.setItem(storageKey(workspaceId, draft.type), JSON.stringify(draft))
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
  if (draft.keywordMode === 'any') return comment.trim().length > 0
  const normalized = comment.toLocaleLowerCase()
  return draft.keywords.some(keyword => draft.keywordMatch === 'exact'
    ? normalized.split(/[^\p{L}\p{N}_]+/u).includes(keyword.toLocaleLowerCase())
    : normalized.includes(keyword.toLocaleLowerCase()))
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
  if (!story && draft.publicReply.enabled && draft.publicReply.mode === 'ai' && !draft.publicReply.instructions.trim()) issues.push('Add trusted business instructions for the AI reply.')
  if (!draft.directMessage.text.trim()) issues.push('Add a direct message.')
  if (draft.directMessage.text.length > 1_000) issues.push('Keep the direct message under 1,000 characters.')
  if (draft.delay.enabled && (!Number.isInteger(draft.delay.duration) || draft.delay.duration < 1 || draft.delay.duration > (draft.delay.unit === 'seconds' ? 900 : 15))) issues.push('Choose a delay between 1 second and 15 minutes.')
  return issues
}
