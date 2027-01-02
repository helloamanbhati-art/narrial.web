import type { DashboardSummary } from './DashboardHome'

export type ActivitySummary = Pick<DashboardSummary, 'activity' | 'range' | 'lastUpdated' | 'directMessages' | 'linkOpens'>

const hour = 3_600_000
const day = 24 * hour
const durations = { '24h': day, '7d': 7 * day, '30d': 30 * day }

export function activitySeries(summary: ActivitySummary) {
  const { activity, range, directMessages, linkOpens } = summary
  // Older API responses have period totals but no event times.
  if (!activity?.length || activity.some(point => !point.start)) {
    return { interval: 'period', points: [{ label: 'Selected period', detail: 'Selected period', directMessages, linkOpens }] }
  }

  const end = Date.parse(summary.lastUpdated)
  const first = Date.parse(activity[0].start)
  const start = range === 'all' ? first : Math.min(first, end - durations[range])
  const interval = range === '24h' ? 'hour' : end - start > 3 * 366 * day ? 'year' : end - start > 31 * day ? 'month' : 'day'
  const hourly = interval === 'hour'
  const monthly = interval === 'month'
  const yearly = interval === 'year'
  const tick = new Intl.DateTimeFormat(undefined, hourly ? { hour: 'numeric' }
    : yearly ? { year: 'numeric' } : monthly ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' })
  const detail = new Intl.DateTimeFormat(undefined, hourly ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : yearly ? { year: 'numeric' } : monthly ? { month: 'long', year: 'numeric' } : { dateStyle: 'medium' })

  // The API returns only occupied hours or days. Walk calendar boundaries
  // locally so a daylight saving change doesn't create a gap or duplicate day.
  const cursor = new Date(start)
  if (hourly) cursor.setTime(first - Math.max(0, Math.ceil((first - start) / hour)) * hour)
  else {
    cursor.setHours(0, 0, 0, 0)
    if (monthly || yearly) cursor.setDate(1)
    if (yearly) cursor.setMonth(0)
  }
  const points = []
  let index = 0
  while (cursor.getTime() <= end) {
    const point = { label: tick.format(cursor), detail: detail.format(cursor), directMessages: 0, linkOpens: 0 }
    if (hourly) cursor.setTime(cursor.getTime() + hour)
    else if (yearly) cursor.setFullYear(cursor.getFullYear() + 1)
    else if (monthly) cursor.setMonth(cursor.getMonth() + 1)
    else cursor.setDate(cursor.getDate() + 1)
    while (index < activity.length && Date.parse(activity[index].start) < cursor.getTime()) {
      point.directMessages += activity[index].directMessages
      point.linkOpens += activity[index].linkOpens
      index++
    }
    points.push(point)
  }
  return { interval, points }
}

export function chartStep(max: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, max / 4)))
  return Math.ceil(max / 4 / unit) * unit
}
