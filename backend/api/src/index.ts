import { createApiRuntime } from './runtime.js'
import { startCommentRunner } from './sales/comment-runner.js'
import { startDmRunner } from './sales/dm-runner.js'
import { openAiSalesModel } from './sales/model.js'

const port = Number.parseInt(process.env.PORT ?? '3001', 10)
const { pool, server, wake, commentDelivery } = createApiRuntime()
const stopComments = process.env.NARRIAL_COMMENT_RUNNER === 'worker' ? undefined : startCommentRunner(commentDelivery, true, wake.COMMENT)
const stopDms = (process.env.NARRIAL_DM_RUNNER ?? process.env.NARRIAL_COMMENT_RUNNER) === 'worker'
  ? undefined : startDmRunner(commentDelivery, openAiSalesModel(process.env), wake.DM)

const host = process.env.HOST ?? '0.0.0.0'
server.listen(port, host, () => {
  console.info(`Narrial API listening on ${host}:${port}`)
})

async function shutdown() {
  server.close()
  await Promise.all([stopComments?.(), stopDms?.()])
  await pool.end()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
