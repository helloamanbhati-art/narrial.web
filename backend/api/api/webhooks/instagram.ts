import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { parseDatabaseConfig } from '@narrial/database'
import { parseMetaConfig } from '../../src/meta/config.js'
import { acceptWebhook, webhookChallenge } from '../../src/sales/webhook.js'
import { object } from '../../src/sales/db.js'

const config = parseMetaConfig(process.env)
const database = new Pool({ connectionString: parseDatabaseConfig(process.env).url })

// Vercel's web-standard handler exposes the original request bytes.
// https://vercel.com/docs/functions/functions-api-reference
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      const challenge = webhookChallenge(new URL(request.url).searchParams, config)
      return challenge ? new Response(challenge) : new Response(null, { status: 403 })
    }
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    const reader = request.body?.getReader()
    const body: Uint8Array[] = []
    let length = 0
    const requestId = randomUUID()
    try {
      if (reader) {
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) break
          length += chunk.value.byteLength
          if (length > 2_000_000) {
            await reader.cancel()
            return new Response(null, { status: 413 })
          }
          body.push(chunk.value)
        }
      }
      await acceptWebhook(database, config, request.headers.get('x-hub-signature-256'), Buffer.concat(body, length))
      return Response.json({ data: null })
    } catch (error) {
      const { status, code } = object(error)
      if (status === 403 || status === 413 || status === 422) return Response.json({ error: { code, requestId } }, { status })
      console.error(JSON.stringify({ event: 'instagram_webhook_retry', requestId }))
      return Response.json({ error: { code: 'WEBHOOK_UNAVAILABLE', requestId } }, { status: 500 })
    } finally {
      reader?.releaseLock()
    }
  },
}
