import type { IncomingMessage, ServerResponse } from 'node:http'
import { getApiHealth } from '../src/health.js'

export default function handler(_request: IncomingMessage, response: ServerResponse) {
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.writeHead(200)
  response.end(JSON.stringify(getApiHealth()))
}
