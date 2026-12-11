// A finished month at a glance: what was saved of what came in, where the money
// went, the biggest expense and how it went against the budget. Shown in the Log
// and sent as a notification on the 1st. Savings and debts are not spending (see summary.ts).

import { categoryName, isSpending, summarize, type EntryLike, type Totals } from '@/lib/money/summary'

export interface RecapEntry extends EntryLike {
  title: string
  category_id?: string | null
  money_categories?: { name?: string | null; icon?: string | null } | { name?: string | null; icon?: string | null }[] | null
}

export interface RecapBudget {
  total: number
  allocations: { category_id: string; amount: number; name: string }[]
}

export interface MonthRecap {
  month: string                     // 'YYYY-MM'
  totals: Totals
  entries: number
  daysLogged: number
  savedShare: number | null         // saved ÷ income; null with no income
  top: { name: string | null; icon: string | null; amount: number; share: number }[]  // up to 3, biggest first
  biggest: { title: string; amount: number; name: string | null } | null
  budget: { total: number; spent: number; left: number; over: { name: string; budget: number; spent: number }[] } | null
  paidOff: string[]                 // debts finished this month (see paidOffIn in debts.ts)
}

const round = (n: number) => Math.round(n * 100) / 100
const iconOf = (e: RecapEntry) => {
  const c = Array.isArray(e.money_categories) ? e.money_categories[0] : e.money_categories
  return c?.icon ?? null
}

// '2026-11' → { start: '2026-11-01', end: '2026-12-01' } (end not included)
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  return { start: `${month}-01`, end: `${next}-01` }
}

export function previousMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export function monthRecap(month: string, entries: RecapEntry[], budget: RecapBudget | null = null, paidOff: string[] = []): MonthRecap {
  const { start, end } = monthRange(month)
  const inMonth = entries.filter(e => e.entry_date >= start && e.entry_date < end)
  const totals = summarize(inMonth)
  const spending = inMonth.filter(isSpending)

  // Where the money went, by category; entries without one are grouped together
  const byCategory = new Map<string, { name: string | null; icon: string | null; amount: number }>()
  const byCategoryId = new Map<string, number>()
  for (const e of spending) {
    const name = categoryName(e)
    const key = name ?? ''
    const row = byCategory.get(key) ?? { name, icon: iconOf(e), amount: 0 }
    row.amount += Number(e.amount) || 0
    byCategory.set(key, row)
    if (e.category_id) byCategoryId.set(e.category_id, (byCategoryId.get(e.category_id) ?? 0) + (Number(e.amount) || 0))
  }
  const top = [...byCategory.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
    .map(c => ({ ...c, amount: round(c.amount), share: totals.spent > 0 ? c.amount / totals.spent : 0 }))

  const biggestEntry = spending.reduce<RecapEntry | null>((best, e) => (!best || Number(e.amount) > Number(best.amount) ? e : best), null)

  const hasBudget = !!budget && budget.total > 0
  return {
    month,
    totals,
    entries: inMonth.length,
    daysLogged: new Set(inMonth.map(e => e.entry_date)).size,
    savedShare: totals.income > 0 ? totals.saved / totals.income : null,
    top,
    biggest: biggestEntry ? { title: biggestEntry.title, amount: round(Number(biggestEntry.amount)), name: categoryName(biggestEntry) } : null,
    budget: hasBudget
      ? {
          total: round(budget.total),
          spent: totals.spent,
          left: round(budget.total - totals.spent),
          over: budget.allocations
            .filter(a => a.amount > 0 && (byCategoryId.get(a.category_id) ?? 0) > a.amount)
            .map(a => ({ name: a.name, budget: round(a.amount), spent: round(byCategoryId.get(a.category_id) ?? 0) }))
            .sort((a, b) => (b.spent - b.budget) - (a.spent - a.budget)),
        }
      : null,
    paidOff,
  }
}
