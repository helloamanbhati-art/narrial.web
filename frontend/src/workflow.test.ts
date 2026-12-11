import { describe, expect, it } from 'vitest'
import { isOutboundWorkflowStage, nextWorkflowStage, workflowAnnouncement, workflowStatus, type WorkflowStage } from './workflow'

describe('hero workflow', () => {
  it('advances through the complete visual-analysis story', () => {
    const expected: WorkflowStage[] = ['cursor-entering','instagram-hover','instagram-click','reel-opening','reel-selected','transferring','receiving','analyzing','dna-extracting','dna-ready','learning','next-generation','generating','content-ready','publishing','published','collecting-performance','complete','resetting','idle']
    let stage: WorkflowStage = 'idle'
    expect(expected.map(() => (stage = nextWorkflowStage(stage)))).toEqual(expected)
  })

  it('announces the important accessible milestones', () => {
    expect(workflowAnnouncement('reel-selected')).toBe('Instagram Reel selected.')
    expect(workflowAnnouncement('transferring')).toBe('Sending Reel to Narrial AI.')
    expect(workflowAnnouncement('analyzing')).toBe('Narrial AI is analyzing the visual.')
    expect(workflowAnnouncement('dna-ready')).toBe('Creative DNA extracted.')
    expect(workflowAnnouncement('content-ready')).toBe('New content ready.')
    expect(workflowAnnouncement('published')).toBe('Published automatically across all channels.')
    expect(workflowAnnouncement('learning')).toBe('Narrial AI is learning from audience behavior.')
    expect(workflowAnnouncement('complete')).toBe('Narrial gets smarter with every post.')
  })

  it('shows software-like processing status beneath Narrial', () => {
    expect(workflowStatus('analyzing')).toBe('Understanding visual…')
    expect(workflowStatus('dna-extracting')).toBe('Getting creative DNA…')
    expect(workflowStatus('learning')).toBe('Learning content patterns…')
    expect(workflowStatus('generating')).toBe('Creating new content…')
    expect(workflowStatus('content-ready')).toBe('New content ready')
    expect(workflowStatus('publishing')).toBe('Uploading new video…')
    expect(workflowStatus('published')).toBe('Video posted')
  })

  it('reverses the data flow only while generated content is being distributed', () => {
    expect(isOutboundWorkflowStage('content-ready')).toBe(false)
    expect(isOutboundWorkflowStage('publishing')).toBe(true)
    expect(isOutboundWorkflowStage('published')).toBe(true)
    expect(isOutboundWorkflowStage('collecting-performance')).toBe(false)
  })
})
