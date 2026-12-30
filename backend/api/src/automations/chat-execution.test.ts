import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Db } from '../sales/db.js'
import { executePublishedChatAutomation } from './chat-execution.js'
import { publishChatAutomation, saveChatAutomation } from './chat-automations.js'

const workspace = '31000000-0000-4000-8000-000000000001'
const connection = '31000000-0000-4000-8000-000000000002'
const contact = '31000000-0000-4000-8000-000000000003'
const conversation = '31000000-0000-4000-8000-000000000004'
const automation = '31000000-0000-4000-8000-000000000005'
const account = '17841400000000001'

describe('published chat execution', () => {
  let pg: PGlite
  let db: Db
  beforeEach(async () => {
    pg = new PGlite()
    const directory = new URL('../../../db/migrations/', import.meta.url)
    for (const file of (await readdir(directory)).filter(file => file.endsWith('.sql')).sort()) {
      await pg.exec(await readFile(new URL(file, directory), 'utf8'))
    }
    db = { query: (sql: string, values?: unknown[]) => pg.query(sql, values) } as Db
    await pg.query(`insert into workspaces (id,name,owner_clerk_user_id) values ($1,'Narrial shop','owner')`, [workspace])
    await pg.query(`insert into channel_connections (id,workspace_id,provider,external_account_id,account_username,state,granted_scopes)
      values ($1,$2,'INSTAGRAM',$3,'narrialai','ACTIVE',$4)`, [connection, workspace, account, ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages']])
    await pg.query(`insert into contacts (id,workspace_id,connection_id,external_user_id,username_snapshot,first_seen_at,last_seen_at)
      values ($1,$2,$3,'17841400000000002','maya',now(),now())`, [contact, workspace, connection])
    await pg.query(`insert into sales_conversations (id,workspace_id,connection_id,account_id,contact_id,last_inbound_at)
      values ($1,$2,$3,$4,$5,now())`, [conversation, workspace, connection, account, contact])
    const config = { name: 'Welcome chat', accountId: account, trigger: { mode: 'exact', keywords: ['Hi'], caseInsensitive: true }, steps: [
      { id: 'welcome', type: 'text', text: 'Hi {{first_name}}!', choices: [{ id: 'details', label: 'Details', action: 'next_step', target: 'details-step' }] },
      { id: 'details-step', type: 'text', text: 'Here are the details.', choices: [] },
    ] }
    await pg.query(`insert into automations (id,workspace_id,connection_id,name,channel,status,trigger_type,trigger_config,draft_config,published_config,published_version,created_by,published_at)
      values ($1,$2,$3,'Welcome chat','INSTAGRAM','PUBLISHED','INCOMING_MESSAGE',$4,$5,$5,1,'owner',now())`,
    [automation, workspace, connection, JSON.stringify(config.trigger), JSON.stringify(config)])
  })
  afterEach(async () => pg.close())

  async function event(id: string, body: string) {
    const receipt = await pg.query<{id: string}>(`insert into webhook_receipts (workspace_id,provider,deduplication_key,external_event_id,signature_valid,encrypted_body,expires_at)
      values ($1,'INSTAGRAM',$2,$2,true,'encrypted',now()+interval '1 day') returning id`, [workspace, id])
    const inquiry = await pg.query<{id: string}>(`insert into sales_inquiries (workspace_id,conversation_id,receipt_id,kind,provider_id,body,occurred_at)
      values ($1,$2,$3,'DM',$4,$5,now()) returning id`, [workspace, conversation, receipt.rows[0].id, id, body])
    return { workspaceId: workspace, connectionId: connection, conversationId: conversation, inquiryId: inquiry.rows[0].id,
      receiptId: receipt.rows[0].id, providerEventId: id, accountId: account, username: 'maya', body }
  }

  it('starts one deterministic flow and follows the configured choice', async () => {
    expect(await executePublishedChatAutomation(db, await event('mid-1', 'hi'))).toBe(true)
    expect((await pg.query<{final_text: string}>('select final_text from reply_actions order by created_at')).rows[0].final_text)
      .toBe('Hi maya!\n\nReply with: Details')
    expect((await pg.query<{status: string}>('select status from automation_executions')).rows[0].status).toBe('WAITING')

    expect(await executePublishedChatAutomation(db, await event('mid-2', 'Details please!'))).toBe(true)
    expect((await pg.query<{final_text: string}>('select final_text from reply_actions order by created_at')).rows.map(row => row.final_text))
      .toEqual(['Hi maya!\n\nReply with: Details', 'Here are the details.'])
    expect((await pg.query<{status: string; current_step_id: string}>('select status,current_step_id from automation_executions')).rows[0])
      .toMatchObject({ status: 'COMPLETED', current_step_id: 'details-step' })
  })

  it('leaves unmatched messages for the existing inbox pipeline', async () => {
    expect(await executePublishedChatAutomation(db, await event('mid-other', 'price'))).toBe(false)
    expect((await pg.query('select id from reply_actions')).rows).toHaveLength(0)
  })

  it('persists a versioned draft and publishes only with the active account permission', async () => {
    const created = await saveChatAutomation(db, workspace, 'owner', {
      name: 'Second chat', accountId: account, trigger: { mode: 'contains', keywords: ['price'], caseInsensitive: true },
      steps: [{ id: 'price-step', type: 'text', text: 'The price team can help.', choices: [] }],
    })
    expect(created).toMatchObject({ status: 'DRAFT', version: 1 })
    const accounts = new Set([account])
    await expect(publishChatAutomation(db, workspace, created.id, created.version, accounts)).rejects.toMatchObject({ code: 'INSTAGRAM_CONNECTION_REQUIRED' })
    await pg.query(`insert into instagram_connection_credentials (connection_id,encrypted_access_token,initialization_vector,authentication_tag)
      values ($1,'token','iv','tag')`, [connection])
    await expect(publishChatAutomation(db, workspace, created.id, created.version, new Set())).rejects.toMatchObject({ code: 'SENDING_PAUSED' })
    const published = await publishChatAutomation(db, workspace, created.id, created.version, accounts)
    expect(published).toMatchObject({ status: 'PUBLISHED', version: 2 })
    await expect(publishChatAutomation(db, workspace, created.id, created.version, accounts)).rejects.toMatchObject({ code: 'AUTOMATION_VERSION_CONFLICT' })
  })
})
