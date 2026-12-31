import { createApiRuntime } from './runtime.js'
import { MetaProviderError } from './meta/meta-client.js'
import { startCommentRunner } from './sales/comment-runner.js'
import { checkDmSubscriptions, startDmRunner } from './sales/dm-runner.js'
import { openAiSalesModel } from './sales/model.js'

const port = Number.parseInt(process.env.PORT ?? '3001', 10)
const { pool, server, wake, redis, commentDelivery } = createApiRuntime()
const stopComments = process.env.NARRIAL_COMMENT_RUNNER === 'worker' ? undefined : startCommentRunner(commentDelivery, true, wake.COMMENT)
const stopDms = (process.env.NARRIAL_DM_RUNNER ?? process.env.NARRIAL_COMMENT_RUNNER) === 'worker'
  ? undefined : startDmRunner(commentDelivery, openAiSalesModel(process.env), wake.DM)

const host = process.env.HOST ?? '0.0.0.0'
server.listen(port, host, () => {
  console.info(`Narrial API listening on ${host}:${port}`)
  const callback = process.env.NARRIAL_REGISTER_INSTAGRAM_WEBHOOK
  if (callback) {
    void commentDelivery.meta.ensureInstagramWebhook(callback)
      .then(async result => {
        console.info(JSON.stringify({ event: 'instagram_subscription_checked', ...result }))
        if (result.active && result.sameCallback && result.messages) await checkDmSubscriptions(commentDelivery, true)
      })
      .catch(error => console.error(JSON.stringify({ event: 'instagram_subscription_failed',
        ...(error instanceof MetaProviderError ? error.diagnostics : {}) })))
  }
})

async function shutdown() {
  server.close()
  await Promise.all([stopComments?.(), stopDms?.()])
  redis.close()
  await pool.end()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
