// Keep the filters identical for the dashboard counts and the Stats chart.
// An open belongs to its own period, even if the message was sent earlier.
const sends = `from reply_actions a join sales_inquiries i
  on (i.workspace_id,i.id)=(a.workspace_id,a.inquiry_id)
  where a.workspace_id=$1 and a.state='SENT' and i.kind='DM'
  and ($2::timestamptz is null or a.sent_at >= $2)`

const opens = `from sales_link_opens o join sales_tracked_links l on l.id=o.link_id
  join reply_actions a on (a.workspace_id,a.id)=(l.workspace_id,l.action_id)
  where l.workspace_id=$1 and a.state='SENT' and ($2::timestamptz is null or o.opened_at >= $2)`

export const activityTotals = `
  (select count(*)::int ${sends}) as "directMessages",
  (select count(*)::int ${opens}) as "linkOpens"`

// Group inbound activity by the viewer's hour of day. Prefer the most
// recently active hour when counts tie, and return null for an empty period.
export const peakActivityHour = `(
  select extract(hour from occurred_at at time zone $3::text)::int
  from sales_inquiries
  where workspace_id=$1 and kind in ('COMMENT', 'DM')
    and ($2::timestamptz is null or occurred_at >= $2)
  group by 1 order by count(*) desc, max(occurred_at) desc limit 1
) as "peakActivityHour"`

// Use elapsed hours (including both occurrences of a repeated DST hour)
// and local calendar days. Only aggregated counts leave the database.
export const activityColumns = `(
  with events as (
    select a.sent_at as occurred, true as dm ${sends}
    union all
    select o.opened_at, false ${opens}
  ), points as (
    select case when $4::boolean then date_bin('1 hour', occurred, date_trunc('hour', now(), $3))
                else date_trunc('day', occurred, $3) end as start,
      count(*) filter (where dm) as "directMessages",
      count(*) filter (where not dm) as "linkOpens"
    from events group by 1
  )
  select coalesce(json_agg(points order by start), '[]') from points
) as activity`
