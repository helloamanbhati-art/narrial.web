import type { AcquirePoll } from '../redis/poll.js'
import { QueueWake } from './queue-wake.js'
import { dmIntervalMs, pollRecovery, Recovery } from './recovery.js'
import { canSend, type SendingAccount } from '../automations/chat-automations.js'
import { MetaProviderError, type createMetaClient } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import type { SalesModel } from './model.js'
import { deliverSalesReply, processSalesInquiry, recoverSalesClaims } from './pipeline.js'
import { storeGraphMessages } from './webhook.js'

type Options = Parameters<typeof deliverSalesReply>[0] & {
  poll?: AcquirePoll
  meta: Pick<ReturnType<typeof createMetaClient>, 'recentDirectMessages'>
}
type ChatAccount = SendingAccount & {
  workspace_id: string; id: string; encrypted_access_token: string; initialization_vector: string; authentication_tag: string
  encryption_key_version: number; has_stories: boolean
}

async function publishedAccounts(db: Options['db'], accounts: Options['accounts']) {
  if (!accounts.size) return []
  const { rows } = await db.query<ChatAccount>(`select c.workspace_id,c.id,c.state,c.external_account_id,c.expires_at,c.granted_scopes,
      true as credentials,k.encrypted_access_token,k.initialization_vector,k.authentication_tag,k.encryption_key_version,rules.has_stories
    from channel_connections c join instagram_connection_credentials k on k.connection_id=c.id
    join lateral (select bool_or(a.trigger_type='STORY_REPLY') as has_stories from automations a
      where (a.workspace_id,a.connection_id)=(c.workspace_id,c.id)
        and a.status='PUBLISHED' and a.trigger_type in ('INCOMING_MESSAGE','STORY_REPLY') and a.published_version>0
        and a.published_config->>'accountId'=c.external_account_id) rules on rules.has_stories is not null
    where c.provider='INSTAGRAM' and c.state='ACTIVE' and c.external_account_id=any($1::text[])`, [[...accounts]])
  return rows.filter(row => canSend(row, row.external_account_id, accounts) && row.encryption_key_version === 1)
}

function accountToken(row: ChatAccount, encryptionKey: Uint8Array) {
  return decryptAccessToken({ ciphertext: row.encrypted_access_token, initializationVector: row.initialization_vector,
    authenticationTag: row.authentication_tag, keyVersion: 1 }, encryptionKey)
}

export async function checkDmSubscriptions({ db, meta, accounts, encryptionKey }: Options & {
  meta: Pick<ReturnType<typeof createMetaClient>, 'checkAccountSubscription'>
}, registerMissing: boolean) {
  const rows = await publishedAccounts(db, accounts)
  console.info(JSON.stringify({ event: 'instagram_dm_accounts', eligible: rows.length }))
  for (const row of rows) {
    try {
      const status = await meta.checkAccountSubscription(row.external_account_id, accountToken(row, encryptionKey), registerMissing)
      console.info(JSON.stringify({ event: 'instagram_dm_subscription', ...status }))
    } catch (error) {
      console.warn(JSON.stringify({ event: 'instagram_dm_subscription_failed',
        ...(error instanceof MetaProviderError ? error.diagnostics : {}) }))
    }
  }
}

export async function recoverRecentDms({ db, meta, accounts, encryptionKey, poll }: Options, signal?: AbortSignal, recovery = new Recovery(), report = false) {
  const rows = await publishedAccounts(db, accounts)
  let matches = 0
  for (const row of rows) {
    if (signal?.aborted) break
    const account = row.external_account_id
    if (!recovery.ready(account)) continue
    const lease = await poll?.(row.workspace_id, row.id, 'DM')
    if (poll && !lease) continue
    let failure: ReturnType<Recovery['failed']> | undefined
    let peak = 0
    const onUsage = (usage: number) => {
      peak = Math.max(peak, usage)
      recovery.received(account, peak)
    }
    try {
      if (signal?.aborted) break
      const token = accountToken(row, encryptionKey)
      const messages = await meta.recentDirectMessages(account, token, onUsage, report)
      // Graph's text-only snapshot lacks story context. Give signed webhooks
      // two polling intervals to claim the receipt before generic DM recovery.
      const cutoff = Date.now() - 2 * dmIntervalMs
      const eligible = row.has_stories ? messages.filter(item => item.timestamp <= cutoff) : messages
      if (!signal?.aborted) matches += await recovery.store(row.id, eligible, item => item.message.mid,
        fresh => storeGraphMessages(db, encryptionKey, account, row.id, fresh, recovery.wake))
    } catch (error) {
      failure = recovery.failed(account, error)
      const code = error instanceof MetaProviderError ? error.diagnostics.metaErrorCode ?? error.diagnostics.httpStatus : undefined
      console.error(JSON.stringify({ event: 'instagram_dm_runner_error', stage: 'conversations', code }))
    } finally {
      await lease?.finish(peak, failure)
    }
  }
  if (matches) console.info(JSON.stringify({ event: 'instagram_dms_recovered', matches }))
  return matches
}

// Keep Graph latency separate from the webhook delivery loop.
export function startDmRecovery(options: Options, wake?: QueueWake) {
  if (!options.accounts.size) return
  const controller = new AbortController()
  const { signal } = controller
  const recovery = new Recovery(wake)
  let first = true
  const done = pollRecovery(signal, dmIntervalMs, () => {
    const report = first
    first = false
    return recoverRecentDms(options, signal, recovery, report)
  },
    () => console.error(JSON.stringify({ event: 'instagram_dm_runner_error', stage: 'sync' })))
  return async () => {
    controller.abort()
    await done
  }
}

// Only start in a persistent API process. Published flows have already queued
// their messages at webhook time, even when catalog automation is disabled.
export function startDmRunner(options: Options, model?: SalesModel, wake = new QueueWake()) {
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
        if (await deliverSalesReply(options, 'dm')) continue
        if (await processSalesInquiry(options.db, model, options.accounts)) continue
      } catch {
        console.error(JSON.stringify({ event: 'instagram_dm_runner_error' }))
      }
      await wake.wait(signal)
    }
  }
  const done = run()
  const stopRecovery = startDmRecovery(options, wake)
  return async () => {
    controller.abort()
    await Promise.all([done, stopRecovery?.()])
  }
}
