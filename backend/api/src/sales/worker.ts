import { setTimeout } from 'node:timers/promises'
import { parseDatabaseConfig } from '@narrial/database'
import { Pool } from 'pg'
import { parseMetaConfig } from '../meta/config.js'
import { createMetaClient } from '../meta/meta-client.js'
import { openAiSalesModel } from './model.js'
import { allowedAccounts, deliverSalesReply, processSalesInquiry, recoverSalesClaims } from './pipeline.js'
import { purgeSalesData } from './retention.js'
import { startCommentRunner } from './comment-runner.js'
import { startDmRecovery } from './dm-runner.js'
import { createCoordination } from '../redis/coordination.js'
import { QueueWake } from './queue-wake.js'

const config = parseMetaConfig(process.env)
const db = new Pool({ connectionString: parseDatabaseConfig(process.env).url, connectionTimeoutMillis: 5000 })
const wake = new QueueWake()
const redis = createCoordination(process.env, () => wake.notify())
const options = { db, poll: redis.poll, meta: createMetaClient(config), encryptionKey: config.tokenEncryptionKey, accounts: allowedAccounts(process.env),
  trackingOrigin: new URL(config.redirectUri).origin }
const model = openAiSalesModel(process.env)
const stopComments = process.env.NARRIAL_COMMENT_RUNNER === 'worker' ? startCommentRunner(options, false, wake) : undefined
const stopDmRecovery = (process.env.NARRIAL_DM_RUNNER ?? process.env.NARRIAL_COMMENT_RUNNER) === 'worker'
  ? startDmRecovery(options, wake) : undefined
const controller = new AbortController()
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => controller.abort())
let nextRecovery = 0
let nextPurge = 0
while (!controller.signal.aborted) {
  try {
    const now = Date.now()
    if (nextRecovery < now) {
      await recoverSalesClaims(db)
      nextRecovery = now + 60_000
    }
    if (nextPurge < now) {
      await purgeSalesData(db)
      nextPurge = now + 60 * 60_000
    }
    // Drain ready replies before starting a potentially slow catalog lookup.
    if (await deliverSalesReply(options)) continue
    if (!await processSalesInquiry(db, model)) await wake.wait(controller.signal, 1000)
  } catch {
    console.error(JSON.stringify({ event: 'instagram_sales_worker_error' }))
    await setTimeout(3000)
  }
}
await Promise.all([stopComments?.(), stopDmRecovery?.()])
redis.close()
await db.end()
