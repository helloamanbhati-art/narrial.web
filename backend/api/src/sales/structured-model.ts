import { object } from './db.js'

// A custom endpoint must have its own credentials. Never forward the default
// OpenAI key to a third-party host, or accept an endpoint from the browser.
export function structuredModel(env: NodeJS.ProcessEnv, fetcher: typeof fetch = fetch) {
  const chat = env.NARRIAL_LLM_CHAT_URL
  const key = chat ? env.NARRIAL_LLM_API_KEY : env.OPENAI_API_KEY
  const model = chat ? env.NARRIAL_LLM_MODEL : env.NARRIAL_SALES_OPENAI_MODEL
  if (!key || !model) return undefined
  const url = new URL(chat || 'https://api.openai.com/v1/responses')
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('INVALID_LLM_ENDPOINT')
  return async (name: string, instructions: string, schema: object, context: unknown, limit: number) => {
    const input = JSON.stringify(context)
    const format = { name, strict: true, schema }
    const payload = chat ? {
      model, max_tokens: limit, response_format: { type: 'json_schema', json_schema: format },
      messages: [{ role: 'system', content: instructions }, { role: 'user', content: input }],
    } : {
      model, store: false, instructions, max_output_tokens: limit, input,
      text: { format: { type: 'json_schema', ...format } },
    }
    const response = await fetcher(url.href, {
      method: 'POST', signal: AbortSignal.timeout(limit > 800 ? 15000 : 8000), redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!response.ok) throw new Error('MODEL_UNAVAILABLE')
    const body = object(await response.json())
    const rawTokens = object(body.usage).total_tokens
    const tokens = typeof rawTokens === 'number' && Number.isSafeInteger(rawTokens) && rawTokens > 0 ? rawTokens : 0
    const choice = Array.isArray(body.choices) ? object(body.choices[0]) : {}
    const output = chat ? object(choice.message).content : Array.isArray(body.output) ? body.output.flatMap(item => {
      const content = object(item).content
      return Array.isArray(content) ? content.map(object) : []
    }).find(item => item.type === 'output_text')?.text : undefined
    const complete = chat ? choice.finish_reason === 'stop' : body.status === 'completed'
    let parsed: unknown
    try { parsed = complete && typeof output === 'string' ? JSON.parse(output) : null } catch { parsed = null }
    return { output: parsed, tokens, model }
  }
}
