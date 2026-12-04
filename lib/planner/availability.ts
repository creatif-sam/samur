import { appLocale, trNow } from '@/lib/i18n'
import { parseDateKey } from '@/lib/dates'
import { formatMinutes, taskSpan, type PlannerTask } from '@/lib/planner/tasks'

// Free time across a week, to send to someone as a message: for each day still to come,
// the gaps between your events inside the hours you choose.

export interface AvailabilityOptions {
  from: number          // minutes after midnight, e.g. 8 * 60
  to: number            // e.g. 20 * 60
  minBlock: number      // shortest gap worth offering, in minutes
  weekdaysOnly: boolean // leave out Saturday and Sunday
}

export const DEFAULT_AVAILABILITY: AvailabilityOptions = { from: 8 * 60, to: 20 * 60, minBlock: 30, weekdaysOnly: false }

export interface DayAvailability {
  day: string                          // YYYY-MM-DD
  blocks: { start: number; end: number }[]
}

const ROUND_TO = 15 // today's free time starts at the next quarter hour

export function weekAvailability(
  days: { day: string; tasks: Pick<PlannerTask, 'start' | 'end'>[] }[],
  opts: AvailabilityOptions,
  now = new Date(),
): DayAvailability[] {
  const pad = (n: number) => String(n).padStart(2, '0')
  const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const out: DayAvailability[] = []
  for (const d of days) {
    if (d.day < todayKey) continue
    const weekday = parseDateKey(d.day).getDay()
    if (opts.weekdaysOnly && (weekday === 0 || weekday === 6)) continue
    let cursor = opts.from
    if (d.day === todayKey) {
      cursor = Math.max(cursor, Math.ceil(nowMinutes / ROUND_TO) * ROUND_TO)
      // Today's hours are over: it isn't "fully booked", it's simply gone
      if (cursor >= opts.to) continue
    }
    const end = opts.to
    const blocks: { start: number; end: number }[] = []
    if (cursor < end) {
      // An event that runs past midnight keeps the rest of the day busy
      const busy = d.tasks.map(taskSpan).sort((a, b) => a.start - b.start)
      for (const b of busy) {
        if (b.end <= cursor) continue
        if (b.start >= end) break
        if (b.start > cursor) blocks.push({ start: cursor, end: b.start })
        cursor = Math.max(cursor, b.end)
        if (cursor >= end) break
      }
      if (cursor < end) blocks.push({ start: cursor, end })
    }
    out.push({ day: d.day, blocks: blocks.filter(b => b.end - b.start >= opts.minBlock) })
  }
  return out
}

// The message, ready for WhatsApp (bold with *stars*) or any other app
export function availabilityMessage(result: DayAvailability[], weekLabel: string) {
  const title = `💜 *${trNow('My availability · {week}', { week: weekLabel })}*`
  const free = result.filter(d => d.blocks.length > 0)
  if (free.length === 0) return `${title}\n\n${trNow("I'm fully booked for the rest of this week. Let's find a time next week 🙏")}`
  const lines = result.map(d => {
    const name = parseDateKey(d.day).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'short' })
    const label = name.charAt(0).toUpperCase() + name.slice(1)
    const body = d.blocks.length
      ? d.blocks.map(b => `• ${formatMinutes(b.start)} – ${formatMinutes(b.end)}`).join('\n')
      : `• ${trNow('Fully booked')}`
    return `*${label}*\n${body}`
  })
  return `${title}\n\n⏰ ${trNow('Here are the times I am available:')}\n\n${lines.join('\n\n')}\n\n👉 ${trNow('Please pick a time that works best for you.')}`
}
