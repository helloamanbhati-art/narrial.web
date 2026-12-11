import { describe, expect, it } from 'vitest'
import { createApiServer } from './server.js'
import { getApiHealth } from './health.js'

describe('API health', () => {
  it('returns a stable healthy service contract', () => {
    expect(getApiHealth()).toEqual({
      service: 'api',
      status: 'ok',
    })
  })

  it('serves the health contract over HTTP', async () => {
    const server = createApiServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected a TCP address')

      const response = await fetch(`http://127.0.0.1:${address.port}/health`)

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ service: 'api', status: 'ok' })
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
      })
    }
  })
})
