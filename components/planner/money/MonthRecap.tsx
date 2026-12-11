'use client'

import { useEffect, useMemo, useState } from 'react'
import { BarChart3, CheckCircle2, HandCoins, PartyPopper, PiggyBank, Receipt, TriangleAlert, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslation } from '@/contexts/TranslationContext'
import { monthRecap, type RecapBudget, type RecapEntry } from '@/lib/money/recap'
import { paidOffIn, type Debt } from '@/lib/money/debts'
import { toLocalDateKey } from '@/lib/money/dates'

// A finished month at a glance, at the top of the Log when you look at it: what
// you saved of what came in, your top categories, the biggest expense and how the
// month went against its budget.

const monthName = (month: string, locale: string | undefined, withYear = false) => {
  const [y, m] = month.split('-').map(Number)
  const name = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', ...(withYear ? { year: 'numeric' } : {}) })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// The month's budget and what each category was given, if one was set
async function loadBudget(month: string): Promise<RecapBudget | null> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: period } = await supabase.from('money_budget_periods').select('id, total_budget')
    .eq('user_id', user.id).eq('scope', 'month').eq('period_start', `${month}-01`).maybeSingle()
  if (!period || !(Number(period.total_budget) > 0)) return null
  const [{ data: allocations }, { data: categories }] = await Promise.all([
    supabase.from('money_budget_allocations').select('amount, category_id').eq('user_id', user.id).eq('budget_period_id', period.id),
    supabase.from('money_categories').select('id, name').eq('user_id', user.id),
  ])
  const names = new Map((categories ?? []).map(c => [c.id as string, c.name as string]))
  return {
    total: Number(period.total_budget),
    allocations: (allocations ?? [])
      .filter(a => a.category_id)
      .map(a => ({ category_id: a.category_id as string, amount: Number(a.amount) || 0, name: names.get(a.category_id as string) ?? '' })),
  }
}

// Debts finished that month (none before the debts table exists)
async function loadPaidOff(month: string): Promise<string[]> {
  const supabase = createClient()
  const { data: debts, error } = await supabase.from('debts').select('*').not('closed_at', 'is', null)
  if (error || !debts?.length) return []
  const closed = (debts as Debt[]).filter(d => d.closed_at?.slice(0, 7) === month)
  if (!closed.length) return []
  const { data: entries } = await supabase.from('money_entries').select('amount, type, entry_date, debt_id').in('debt_id', closed.map(d => d.id))
  return paidOffIn(month, closed, entries ?? [], toLocalDateKey(new Date()))
}

export function MonthRecapCard({ month, entries, format }: { month: string; entries: RecapEntry[]; format: (n: number) => string }) {
  const { tr, locale } = useTranslation()
  const [budget, setBudget] = useState<RecapBudget | null>(null)
  const [paidOff, setPaidOff] = useState<string[]>([])

  useEffect(() => {
    let live = true
    loadBudget(month).then(b => { if (live) setBudget(b) }).catch(() => { /* no budget shown */ })
    loadPaidOff(month).then(p => { if (live) setPaidOff(p) }).catch(() => { /* none shown */ })
    return () => { live = false }
  }, [month])

  const recap = useMemo(() => monthRecap(month, entries, budget, paidOff), [month, entries, budget, paidOff])
  if (recap.entries === 0) return null
  const { totals, savedShare, top, biggest } = recap

  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 text-left dark:border-violet-900 dark:bg-violet-950/30" aria-label={tr('{month} at a glance', { month: monthName(month, locale) })}>
      <div className="flex items-center gap-2">
        <BarChart3 className="h-4 w-4 text-violet-600 dark:text-violet-300" />
        <h3 className="text-sm font-black">{tr('{month} at a glance', { month: monthName(month, locale) })}</h3>
      </div>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {tr('{n} {n:entry|entries} on {days} {days:day|days}', { n: recap.entries, days: recap.daysLogged })}
      </p>

      {/* What was kept */}
      {savedShare !== null && (
        <p className="mt-3 flex items-start gap-2 text-sm font-semibold">
          <PiggyBank className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          {totals.saved > 0
            ? tr('You saved {percent}% of what came in ({amount}).', { percent: Math.round(savedShare * 100), amount: format(totals.saved) })
            : tr('Nothing went to savings this month.')}
        </p>
      )}

      {/* Where it went */}
      {top.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('Where it went')}</p>
          {top.map(c => (
            <div key={c.name ?? ''}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 truncate font-semibold">{c.icon ? `${c.icon} ` : ''}{c.name ?? tr('Uncategorized')}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span className="font-bold text-foreground">{format(c.amount)}</span> · {Math.round(c.share * 100)}%
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-violet-100 dark:bg-violet-900/50">
                <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max(3, Math.round(c.share * 100))}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {biggest && (
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Receipt className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{tr('Biggest expense: {title}, {amount}', { title: biggest.title, amount: format(biggest.amount) })}</span>
        </p>
      )}

      {/* Debts: what went to them, and any finished */}
      {totals.debts > 0 && (
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <HandCoins className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
          <span>{tr('{amount} went to debts.', { amount: format(totals.debts) })}</span>
        </p>
      )}
      {recap.paidOff.length > 0 && (
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
          <PartyPopper className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{tr('Paid off: {list}', { list: recap.paidOff.join(', ') })}</span>
        </p>
      )}

      {/* Against the budget */}
      {recap.budget && (
        recap.budget.left >= 0 ? (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 dark:bg-green-950/40 dark:text-green-300">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {tr('Within budget, with {amount} to spare.', { amount: format(recap.budget.left) })}
              {recap.budget.over.length > 0 && <> {tr('Over in {list}.', { list: recap.budget.over.map(o => o.name).join(', ') })}</>}
            </span>
          </p>
        ) : (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {tr('Over budget by {amount}.', { amount: format(-recap.budget.left) })}
              {recap.budget.over.length > 0 && <> {tr('Over in {list}.', { list: recap.budget.over.map(o => o.name).join(', ') })}</>}
            </span>
          </p>
        )
      )}
    </section>
  )
}

// In the first days of a month: last month's recap is ready
export function RecapBanner({ month, onOpen, onDismiss }: { month: string; onOpen: () => void; onDismiss: () => void }) {
  const { tr, locale } = useTranslation()
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-2.5 text-white">
      <BarChart3 className="h-4 w-4 shrink-0" />
      <button onClick={onOpen} className="min-w-0 flex-1 text-left text-sm font-bold">
        {tr('Your {month} recap is ready', { month: monthName(month, locale) })}
        <span className="ml-1.5 text-xs font-semibold text-white/80 underline underline-offset-2">{tr('See it')}</span>
      </button>
      <button onClick={onDismiss} aria-label={tr('Dismiss')} className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-white/15">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

const SEEN = 'money-recap-seen:'
export const recapSeen = (month: string) => { try { return localStorage.getItem(SEEN + month) === '1' } catch { return false } }
export const markRecapSeen = (month: string) => { try { localStorage.setItem(SEEN + month, '1') } catch { /* storage unavailable */ } }
