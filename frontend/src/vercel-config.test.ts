import { describe, expect, it } from 'vitest'
import config from '../../vercel.json'

describe('repository-root Vercel deployment', () => {
  it('builds the frontend and serves deep links through the SPA entry point', () => {
    expect(config.buildCommand).toBe('npm run build:frontend')
    expect(config.outputDirectory).toBe('frontend/dist')
    expect(config.rewrites).toContainEqual({
      source: '/(.*)',
      destination: '/index.html',
    })
  })
})
