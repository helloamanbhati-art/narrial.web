import { describe, expect, it } from 'vitest'
import { getApiBaseUrl } from './api-config.js'

describe('frontend API configuration', () => {
  it('accepts independent local and deployed API origins', () => {
    expect(getApiBaseUrl({ VITE_API_BASE_URL: 'http://localhost:3001/' })).toBe('http://localhost:3001')
    expect(getApiBaseUrl({ VITE_API_BASE_URL: 'https://api-dev.narrial.in' })).toBe('https://api-dev.narrial.in')
  })

  it('supports VITE_URL as a deployment-compatible alias', () => {
    expect(getApiBaseUrl({ VITE_URL: 'https://backend.example.com/' })).toBe('https://backend.example.com')
  })

  it('rejects insecure remote API origins', () => {
    expect(() => getApiBaseUrl({ VITE_API_BASE_URL: 'http://api-dev.narrial.in' })).toThrow('HTTPS')
  })
})
