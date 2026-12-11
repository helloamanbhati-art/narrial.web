export type WorkflowStage =
  | 'idle' | 'cursor-entering' | 'instagram-hover' | 'instagram-click'
  | 'reel-opening' | 'reel-selected' | 'transferring' | 'receiving'
  | 'analyzing' | 'dna-extracting' | 'dna-ready' | 'generating'
  | 'content-ready' | 'publishing' | 'published' | 'collecting-performance'
  | 'learning' | 'next-generation' | 'complete' | 'resetting'

const stages: WorkflowStage[] = [
  'idle','cursor-entering','instagram-hover','instagram-click','reel-opening',
  'reel-selected','transferring','receiving','analyzing','dna-extracting','dna-ready',
  'learning','next-generation','generating','content-ready','publishing','published',
  'collecting-performance','complete','resetting',
]

export const stageDuration: Record<WorkflowStage, number> = {
  idle: 900, 'cursor-entering': 850, 'instagram-hover': 500,
  'instagram-click': 350, 'reel-opening': 850, 'reel-selected': 700,
  transferring: 1350, receiving: 900, analyzing: 4200,
  'dna-extracting': 4200, 'dna-ready': 900, learning: 4200,
  'next-generation': 900, generating: 4500, 'content-ready': 4200,
  publishing: 3300, published: 1300, 'collecting-performance': 2100,
  complete: 2400, resetting: 700,
}

export function nextWorkflowStage(stage: WorkflowStage): WorkflowStage {
  return stages[(stages.indexOf(stage) + 1) % stages.length]
}

export function workflowAnnouncement(stage: WorkflowStage): string {
  if (stage === 'reel-selected') return 'Instagram Reel selected.'
  if (stage === 'transferring') return 'Sending Reel to Narrial AI.'
  if (stage === 'analyzing') return 'Narrial AI is analyzing the visual.'
  if (stage === 'dna-ready') return 'Creative DNA extracted.'
  if (stage === 'content-ready') return 'New content ready.'
  if (stage === 'published') return 'Published automatically across all channels.'
  if (stage === 'learning') return 'Narrial AI is learning from audience behavior.'
  if (stage === 'complete') return 'Narrial gets smarter with every post.'
  return ''
}

export function workflowStatus(stage: WorkflowStage): string {
  const status: Partial<Record<WorkflowStage, string>> = {
    receiving: 'Content received',
    analyzing: 'Understanding visual…',
    'dna-extracting': 'Getting creative DNA…',
    'dna-ready': 'Creative DNA ready',
    learning: 'Learning content patterns…',
    'next-generation': 'Preparing creation engine…',
    generating: 'Creating new content…',
    'content-ready': 'New content ready',
    publishing: 'Uploading new video…',
    published: 'Video posted',
    'collecting-performance': 'Reading performance…',
    complete: 'Cycle complete',
  }
  return status[stage] ?? ''
}

export function isOutboundWorkflowStage(stage: WorkflowStage): boolean {
  return stage === 'publishing' || stage === 'published'
}
