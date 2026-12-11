'use client'

import { useEffect, useMemo, useState } from 'react'
import { Gauge, TriangleAlert } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslation } from '@/contexts/TranslationContext'
import { safeToSpend } from '@/lib/money/safeToSpend'
import { toLocalDateKey } from '@/lib/money/dates'
import type { EntryLike } from '@/lib/money/summary'

// At the top of the Log for the current month or week, when it has a budget:
// what can be spent today and still end the period within budget.
export function SafeToSpend({ scope, start, end, entries, format }: {
  scope: 'month' | 'week'
  start: string              // 'YYYY-MM-DD'
  end: string                // not included
  entries: EntryLike[]
  format: (n: number) => string
}) {
  const { tr } = useTranslation()
  const [budget, setBudget] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    ;(async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase.from('money_budget_periods').select('total_budget')
        .eq('user_id', user.id).eq('scope', scope).eq('period_start', start).maybeSingle()
      if (live) setBudget(data ? Number(data.total_budget) || 0 : 0)
    })().catch(() => { /* nothing shown */ })
    return () => { live = false }
  }, [scope, start])

  const today = toLocalDateKey(new Date())
  const s = useMemo(() => (budget ? safeToSpend(budget, entries, today, start, end) : null), [budget, entries, today, start, end])
  if (!s) return null

  // Over the whole budget
  if (s.left < 0) {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-bold">
            {scope === 'month'
              ? tr("Over this month's budget by {amount}", { amount: format(-s.left) })
              : tr("Over this week's budget by {amount}", { amount: format(-s.left) })}
          </p>
          <p className="text-[11px] opacity-80">{tr('Anything more you spend adds to it.')}</p>
        </div>
      </div>
    )
  }

  const over = s.today < 0
  return (
    <div className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${over
      ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
      : 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30'}`}
    >
      <Gauge className={`h-5 w-5 shrink-0 ${over ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`} />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          {over ? tr("Over today's share") : tr('Safe to spend today')}
        </p>
        <p className={`text-lg font-black tabular-nums leading-tight ${over ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
          {format(Math.abs(s.today))}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {over
            ? s.nextDaily !== null
              ? tr('Then {amount} a day for the {n} {n:day|days} after today', { amount: format(s.nextDaily), n: s.daysLeft - 1 })
              : scope === 'month' ? tr('Last day of the month') : tr('Last day of the week')
            : s.daysLeft > 1
              ? tr('{amount} a day keeps you within budget for the {n} days left', { amount: format(s.daily), n: s.daysLeft })
              : scope === 'month' ? tr('Last day of the month') : tr('Last day of the week')}
        </p>
      </div>
    </div>
  )
}
