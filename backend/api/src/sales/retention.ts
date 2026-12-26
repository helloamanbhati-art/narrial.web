import { transaction, type Database } from './db.js'

export async function purgeSalesData(db: Database) {
  await transaction(db, async client => {
    const { rows } = await client.query<{id: string; workspace_id: string}>(`select i.id,i.workspace_id
      from sales_inquiries i join webhook_receipts r on (r.workspace_id,r.id)=(i.workspace_id,i.receipt_id)
      where r.expires_at<now() order by r.expires_at limit 1000 for update of i skip locked`)
    for (const row of rows) await client.query(`with removed as (
      delete from sales_inquiries where workspace_id=$1 and id=$2 returning receipt_id,workspace_id
    ) update webhook_receipts r set encrypted_body='',external_event_id=null from removed m where (r.workspace_id,r.id)=(m.workspace_id,m.receipt_id)`,
    [row.workspace_id, row.id])
    await client.query(`delete from webhook_receipts where expires_at<now()-interval '8 days' and encrypted_body='' and not exists
      (select 1 from sales_inquiries i where (i.workspace_id,i.receipt_id)=(webhook_receipts.workspace_id,webhook_receipts.id))`)
    await client.query(`delete from sales_conversations s using workspaces w where s.workspace_id=w.id
      and s.last_inbound_at<now()-make_interval(days=>w.retention_days) and not exists
      (select 1 from sales_inquiries i where (i.workspace_id,i.conversation_id)=(s.workspace_id,s.id))`)
    await client.query(`delete from contacts c using workspaces w where c.workspace_id=w.id and c.last_seen_at<now()-make_interval(days=>w.retention_days)
      and not exists(select 1 from sales_conversations s where (s.workspace_id,s.contact_id)=(c.workspace_id,c.id))
      and not exists(select 1 from comment_threads t where (t.workspace_id,t.contact_id)=(c.workspace_id,c.id))
      and not exists(select 1 from comments m where (m.workspace_id,m.contact_id)=(c.workspace_id,c.id))`)
  })
}
