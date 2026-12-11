import { describe, expect, it } from 'vitest'
import { parseDatabaseConfig } from './config.js'

describe('parseDatabaseConfig', () => {
  it('accepts a PostgreSQL connection URL', () => {
    expect(parseDatabaseConfig({ DATABASE_URL: 'postgresql://user:pass@localhost:5432/narrial' })).toEqual({
      url: 'postgresql://user:pass@localhost:5432/narrial',
    })
  })

  it.each([undefined, '', 'https://localhost/narrial'])('rejects an invalid database URL', (DATABASE_URL) => {
    expect(() => parseDatabaseConfig({ DATABASE_URL })).toThrow('DATABASE_URL must be a valid PostgreSQL URL')
  })
})
