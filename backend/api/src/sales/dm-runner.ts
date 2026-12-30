import { QueueWake } from './queue-wake.js'
import type { SalesModel } from './model.js'
import { deliverSalesReply, processSalesInquiry, recoverSalesClaims } from './pipeline.js'

// Only start in a persistent API process. Published flows have already queued
// their messages at webhook time, even when catalog automation is disabled.
export function startDmRunner(options: Parameters<typeof deliverSalesReply>[0], model?: SalesModel, wake = new QueueWake()) {
  if (!options.accounts.size) return
  const controller = new AbortController()
  const { signal } = controller
  const run = async () => {
    let recovery = 0
    while (!signal.aborted) {
      try {
        if (Date.now() >= recovery) {
          await recoverSalesClaims(options.db, options.accounts, 'dm')
          recovery = Date.now() + 60_000
        }
        const sent = await deliverSalesReply(options, 'dm')
        const processed = await processSalesInquiry(options.db, model, options.accounts)
        if (sent || processed) continue
      } catch {
        console.error(JSON.stringify({ event: 'instagram_dm_runner_error' }))
      }
      await wake.wait(signal)
    }
  }
  const done = run()
  return async () => {
    controller.abort()
    await done
  }
}
