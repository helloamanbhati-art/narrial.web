import type { AcquirePoll } from '../redis/poll.js'
import { QueueWake } from './queue-wake.js'
import { commentIntervalMs, pollRecovery, Recovery } from './recovery.js'
import { setTimeout as sleep } from 'node:timers/promises'
import { matchesComment, type CommentAutomation } from '@narrial/contracts'
import { canSend, type SendingAccount } from '../automations/chat-automations.js'
import { MetaProviderError, type createMetaClient } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import { deliverSalesReply, recoverSalesClaims } from './pipeline.js'
import { storeGraphComments } from './webhook.js'

type Options = Parameters<typeof deliverSalesReply>[0] & {
  poll?: AcquirePoll
  meta: Pick<ReturnType<typeof createMetaClient>, 'recentComments'>
}
type ActiveAccount = SendingAccount & {
  workspace_id: string; id: string; encrypted_access_token: string; initialization_vector: string; authentication_tag: string; encryption_key_version: number
  rules: CommentAutomation[]
}

function report(stage: string, error: unknown) {
  const code = error instanceof MetaProviderError ? error.diagnostics.metaErrorCode ?? error.diagnostics.httpStatus : undefined
  console.error(JSON.stringify({ event: 'instagram_comment_runner_error', stage, code }))
}

// Recover missed notifications from Meta, without turning historical comments
// into inbox leads or invoking the independent catalog assistant.
export async function recoverRecentComments({ db, meta, accounts, encryptionKey, poll }: Options, cycle = 0, signal?: AbortSignal, recovery = new Recovery()) {
  if (!accounts.size) return 0
  const { rows } = await db.query<ActiveAccount>(`select c.workspace_id,c.id,c.state,c.external_account_id,c.expires_at,c.granted_scopes,
      true as credentials,k.encrypted_access_token,k.initialization_vector,k.authentication_tag,k.encryption_key_version,
      active.rules from channel_connections c join instagram_connection_credentials k on k.connection_id=c.id
      join lateral (select jsonb_agg(a.published_config order by a.id) as rules from automations a
        where (a.workspace_id,a.connection_id)=(c.workspace_id,c.id) and a.status='PUBLISHED'
          and a.trigger_type='COMMENT_TO_DM' and a.published_version>0
          and a.published_config->>'accountId'=c.external_account_id) active on active.rules is not null
      where c.provider='INSTAGRAM' and c.state='ACTIVE' and c.external_account_id=any($1::text[])`, [[...accounts]])
  let matches = 0
  for (const row of rows) {
    const account = row.external_account_id
    if (signal?.aborted) break
    if (!recovery.ready(account) || !canSend(row, account, accounts) || row.encryption_key_version !== 1) continue
    const lease = await poll?.(row.workspace_id, row.id, 'COMMENT')
    if (poll && !lease) continue
    let failure: ReturnType<Recovery['failed']> | undefined
    let peak = 0
    const onUsage = (usage: number) => {
      peak = Math.max(peak, usage)
      recovery.received(account, peak)
    }
    try {
      if (signal?.aborted) break
      const token = decryptAccessToken({ ciphertext: row.encrypted_access_token, initializationVector: row.initialization_vector,
        authenticationTag: row.authentication_tag, keyVersion: 1 }, encryptionKey)
      const targets = [...new Set(row.rules.map(rule => rule.selectedMediaId))]
      // One recent-media page and at most one extra post per account per cycle.
      const specific = targets.filter(id => id !== null)
      const pages: (string | null)[] = targets.includes(null) ? [null] : []
      if (specific.length) pages.push(specific[cycle % specific.length])
      const seen = new Set<unknown>()
      for (const mediaId of pages) {
        if (signal?.aborted || !recovery.ready(account) || (lease && Date.now() >= lease.expiresAt)) break
        const comments = await meta.recentComments(account, mediaId, token, onUsage)
        const eligible = comments.filter(comment => {
          if (seen.has(comment.id) || typeof comment.text !== 'string') return false
          seen.add(comment.id)
          const text = comment.text
          return row.rules.some(rule => (rule.mediaSelectionMode === 'any' || rule.selectedMediaId === comment.media.id) &&
            matchesComment(text, rule))
        })
        if (!signal?.aborted) matches += await recovery.store(row.id, eligible, item => item.id,
          fresh => storeGraphComments(db, encryptionKey, account, row.id, fresh, recovery.wake))
      }
    } catch (error) {
      failure = recovery.failed(account, error)
      report('recent_comments', error)
    } finally {
      await lease?.finish(peak, failure)
    }
  }
  if (matches) console.info(JSON.stringify({ event: 'instagram_comments_recovered', matches }))
  return matches
}

// Node services only. This runner handles just published comment jobs. The full
// sales worker can also claim them safely via FOR UPDATE SKIP LOCKED.
export function startCommentRunner(options: Options, embedded = true, wake = new QueueWake()) {
  if (!options.accounts.size) return
  const controller = new AbortController()
  const { signal } = controller
  async function loop(stage: string, interval: number | QueueWake, task: () => Promise<unknown>) {
    while (!signal.aborted) {
      try {
        if (await task() === true) continue
      } catch (error) { report(stage, error) }
      if (typeof interval !== 'number') await interval.wait(signal)
      else await sleep(interval, undefined, { signal }).catch(() => undefined)
    }
  }
  let cycle = 0
  const recovery = new Recovery(wake)
  const jobs = [pollRecovery(signal, commentIntervalMs, () => recoverRecentComments(options, cycle++, signal, recovery),
    error => report('sync', error))]
  if (embedded) {
    jobs.push(loop('delivery', wake, () => deliverSalesReply(options, 'comment')))
    jobs.push(loop('recovery', 60_000, () => recoverSalesClaims(options.db, options.accounts)))
  }
  return async () => {
    controller.abort()
    await Promise.all(jobs)
  }
}
