import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApiRuntime } from '../src/runtime.js'

const { requestHandler } = createApiRuntime()

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  await requestHandler(request, response)
}
