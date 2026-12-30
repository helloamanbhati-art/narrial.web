import { createApiRuntime } from './runtime.js'
import { startCommentRunner } from './sales/comment-runner.js'

const port = Number.parseInt(process.env.PORT ?? '3001', 10)
const { pool, server, commentDelivery } = createApiRuntime()
const stopComments = process.env.NARRIAL_COMMENT_RUNNER === 'worker' ? undefined : startCommentRunner(commentDelivery)

const host = process.env.HOST ?? '0.0.0.0'
server.listen(port, host, () => {
  console.info(`Narrial API listening on ${host}:${port}`)
})

async function shutdown() {
  server.close()
  await stopComments?.()
  await pool.end()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
