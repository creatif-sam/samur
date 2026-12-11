// "Safe to spend today": the budget that's left, shared over the days left, so a
// month (or week) budget becomes one number for today. Only real spending counts
// (savings and debts don't, see summary.ts). Spending already logged for later
// days (rent on the 28th) is taken off first, as it's already promised.

import { spentOf, type EntryLike } from '@/lib/money/summary'

export interface SafeToSpend {
  daysLeft: number          // today included
  daily: number             // a fair share per day, from the start of today
  today: number             // today's share minus what was spent today (negative: over)
  left: number              // budget minus all spending in the period (negative: over budget)
  nextDaily: number | null  // the share per day from tomorrow, once today's is spent
}

const toUtc = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
// Rounded down, so following it never goes over
const floor2 = (n: number) => Math.floor(n * 100 + 1e-6) / 100
const round2 = (n: number) => Math.round(n * 100) / 100

// start and end are 'YYYY-MM-DD', end not included; today must be inside them
export function safeToSpend(budget: number, entries: EntryLike[], today: string, start: string, end: string): SafeToSpend | null {
  if (!(budget > 0) || today < start || today >= end) return null
  const inPeriod = entries.filter(e => e.entry_date >= start && e.entry_date < end)
  const spentToday = spentOf(inPeriod.filter(e => e.entry_date === today))
  const elsewhere = spentOf(inPeriod.filter(e => e.entry_date !== today))
  const daysLeft = Math.round((toUtc(end) - toUtc(today)) / 86_400_000)
  const left = round2(budget - elsewhere - spentToday)
  const daily = floor2(Math.max(0, budget - elsewhere) / daysLeft)
  return {
    daysLeft,
    daily,
    today: round2(daily - spentToday),
    left,
    nextDaily: daysLeft > 1 ? floor2(Math.max(0, left) / (daysLeft - 1)) : null,
  }
}
