'use client'

import { appLocale } from '@/lib/i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import MoneyAddModal from './MoneyAddModal'
import MoneyEditModal from './MoneyEditModal'
import { MoneyEntry } from '@/lib/types'
import { checkMonthlyBudgetAlerts } from '@/lib/money/checkMonthlyBudgetAlerts'
import { formatWeekRange, parseDateKey, toLocalDateKey, weekStart } from '@/lib/money/dates'
import { useMoneyFormat } from '@/lib/money/useMoneyFormat'
import { compareSpending, isDebtEntry, isSavingsEntry, spentOf, summarize } from '@/lib/money/summary'
import { ChevronLeft, ChevronRight, Download, HandCoins, PiggyBank, Search, TrendingDown, TrendingUp, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { MonthRecapCard, RecapBanner, markRecapSeen, recapSeen } from './MonthRecap'
import { previousMonth } from '@/lib/money/recap'
import { debtEntryLabel, useDebtNames } from './debtLabels'
import { SafeToSpend } from './SafeToSpend'

type Scope = 'month' | 'week' | 'all'

type Grouped = {
  key: string
  dateLabel: string
  spent: number
  items: MoneyEntry[]
}

function getEntryAccent(e: MoneyEntry) {
  if (isDebtEntry(e)) {
    return { border: 'border-l-4 border-l-indigo-400 dark:border-l-indigo-500', icon: 'bg-indigo-50 dark:bg-indigo-950/40', amount: 'text-indigo-600 dark:text-indigo-400', sign: e.type === 'income' ? '←' : '→' }
  }
  if (isSavingsEntry(e)) {
    return { border: 'border-l-4 border-l-amber-400 dark:border-l-amber-500', icon: 'bg-amber-50 dark:bg-amber-950/40', amount: 'text-amber-600 dark:text-amber-400', sign: e.type === 'income' ? '←' : '→' }
  }
  if (e.type === 'income') {
    return { border: 'border-l-4 border-l-green-400', icon: 'bg-green-50 dark:bg-green-950/40', amount: 'text-green-600 dark:text-green-400', sign: '+' }
  }
  return { border: 'border-l-4 border-l-red-400', icon: 'bg-red-50 dark:bg-red-950/40', amount: 'text-red-600 dark:text-red-400', sign: '-' }
}

const SELECT = '*, money_categories(name, icon)'

export default function MoneyLog({
  open,
  setOpen,
}: {
  open: boolean
  setOpen: (v: boolean) => void
}) {
  const supabase = createClient()
  const { t, tr } = useTranslation()
  const now = new Date()

  const [entries, setEntries] = useState<MoneyEntry[]>([])
  const [previousSpent, setPreviousSpent] = useState<number | null>(null)
  const [previousCount, setPreviousCount] = useState(0)
  const [recapDismissed, setRecapDismissed] = useState(true) // until storage is read
  const [allEntries, setAllEntries] = useState<MoneyEntry[] | null>(null) // for searching every period
  const { symbol, format } = useMoneyFormat()
  const debtNames = useDebtNames()
  const [searchQuery, setSearchQuery] = useState('')
  const [editingEntry, setEditingEntry] = useState<MoneyEntry | null>(null)
  const [scope, setScope] = useState<Scope>('month')
  const [month, setMonth] = useState(now.getMonth())
  const [year, setYear] = useState(now.getFullYear())
  const [weekOffset, setWeekOffset] = useState(0)
  // Removals wait a few seconds so they can be undone
  const pendingDeletes = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>())

  // The period on screen and the one before it (for "less than last month")
  const range = useCallback((offset = 0) => {
    if (scope === 'week') return { start: weekStart(weekOffset + offset), end: weekStart(weekOffset + offset + 1) }
    if (scope === 'month') return { start: new Date(year, month + offset, 1), end: new Date(year, month + offset + 1, 1) }
    return null
  }, [scope, weekOffset, month, year])

  const fetchEntries = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const period = range()
    let query = supabase.from('money_entries').select(SELECT).eq('user_id', user.id)
    if (period) query = query.gte('entry_date', toLocalDateKey(period.start)).lt('entry_date', toLocalDateKey(period.end))
    const before = range(-1)
    const [{ data }, prev] = await Promise.all([
      query.order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
      before
        ? supabase.from('money_entries').select('*, money_categories(name)').eq('user_id', user.id)
          .gte('entry_date', toLocalDateKey(before.start)).lt('entry_date', toLocalDateKey(before.end))
        : Promise.resolve({ data: null }),
    ])
    setEntries((data ?? []) as MoneyEntry[])
    setPreviousSpent(before && prev.data ? spentOf(prev.data as unknown as MoneyEntry[]) : null)
    setPreviousCount(before && prev.data ? prev.data.length : 0)
    setAllEntries(null) // a search reloads everything fresh
  }, [range, supabase])

  useEffect(() => {
    void fetchEntries()
  }, [fetchEntries])

  // Opened from the recap notification: /protected/planner/day?mode=money&month=2026-11
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('month')
    const match = wanted?.match(/^(\d{4})-(\d{2})$/)
    if (!match) return
    setScope('month')
    setYear(Number(match[1]))
    setMonth(Number(match[2]) - 1)
  }, [])

  // Searching looks through every period, not only the one on screen
  const searching = searchQuery.trim().length > 0
  useEffect(() => {
    if (!searching || allEntries) return
    let live = true
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase.from('money_entries').select(SELECT).eq('user_id', user.id)
        .order('entry_date', { ascending: false }).order('created_at', { ascending: false })
      if (live) setAllEntries((data ?? []) as MoneyEntry[])
    })()
    return () => { live = false }
  }, [searching, allEntries, supabase])

  function stepPeriod(dir: -1 | 1) {
    if (scope === 'week') setWeekOffset(w => w + dir)
    else if (scope === 'month') {
      const d = new Date(year, month + dir, 1)
      setMonth(d.getMonth())
      setYear(d.getFullYear())
    }
  }
  const atCurrent = scope === 'all' || (scope === 'week' ? weekOffset === 0 : month === now.getMonth() && year === now.getFullYear())
  function backToNow() {
    setWeekOffset(0)
    setMonth(now.getMonth())
    setYear(now.getFullYear())
  }

  // Removed at once on screen, deleted after a few seconds unless undone
  function deleteEntry(entry: MoneyEntry) {
    setEntries(prev => prev.filter(e => e.id !== entry.id))
    setAllEntries(prev => prev && prev.filter(e => e.id !== entry.id))
    const run = async () => {
      pendingDeletes.current.delete(entry.id)
      const { error } = await supabase.from('money_entries').delete().eq('id', entry.id)
      if (error) {
        toast.error(t.error, { description: error.message })
        void fetchEntries()
        return
      }
      await checkMonthlyBudgetAlerts()
    }
    pendingDeletes.current.set(entry.id, { timer: setTimeout(run, 5000), run })
    toast(tr('Entry deleted'), {
      description: `${entry.title} · ${format(entry.amount)}`,
      duration: 5000,
      action: {
        label: tr('Undo'),
        onClick: () => {
          const pending = pendingDeletes.current.get(entry.id)
          if (pending) clearTimeout(pending.timer)
          pendingDeletes.current.delete(entry.id)
          void fetchEntries()
        },
      },
    })
  }
  // Leaving the tab doesn't cancel a removal: it's done straight away
  useEffect(() => () => {
    for (const { timer, run } of pendingDeletes.current.values()) { clearTimeout(timer); void run() }
  }, [])

  const visibleEntries = useMemo(() => {
    const source = searching ? (allEntries ?? []) : entries
    const q = searchQuery.trim().toLowerCase()
    if (!q) return source
    return source.filter(
      e =>
        e.title.toLowerCase().includes(q) ||
        (e.money_categories?.name ?? '').toLowerCase().includes(q) ||
        String(e.amount).includes(q),
    )
  }, [searching, allEntries, entries, searchQuery])

  function exportToExcel() {
    if (visibleEntries.length === 0) {
      toast.error(t.money.exportError)
      return
    }
    const sortedEntries = [...visibleEntries].sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    const escape = (val: string) => `"${String(val).replace(/"/g, '""')}"`
    const csvRows: string[] = []
    csvRows.push(
      [t.money.date, t.money.title, `${t.money.amount} (${symbol})`, t.money.type, t.money.category]
        .map(escape)
        .join(','),
    )
    sortedEntries.forEach(entry => {
      const row = [
        parseDateKey(entry.entry_date).toLocaleDateString(appLocale()),
        entry.title,
        entry.amount.toFixed(2),
        isDebtEntry(entry) ? tr('Debt') : isSavingsEntry(entry) ? tr('Savings') : entry.type === 'income' ? t.money.income : t.money.expense,
        entry.money_categories?.name ?? t.money.uncategorized,
      ]
      csvRows.push(row.map(escape).join(','))
    })
    const blob = new Blob(['﻿' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    const periodLabel = searching ? 'search' : scope === 'all' ? 'all' : scope === 'week' ? `week-${weekOffset}` : `${year}-${String(month + 1).padStart(2, '0')}`
    link.setAttribute('href', url)
    link.setAttribute('download', `money-log-${periodLabel}-${toLocalDateKey(new Date())}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success(t.money.exportSuccess, { description: `${visibleEntries.length} ${t.money.entriesExported}` })
  }

  const grouped = useMemo<Grouped[]>(() => {
    const map: Record<string, Grouped> = {}
    visibleEntries.forEach(e => {
      if (!map[e.entry_date]) {
        const label = parseDateKey(e.entry_date).toLocaleDateString(appLocale(), {
          weekday: 'long', day: 'numeric', month: 'short', ...(searching || scope === 'all' ? { year: 'numeric' } : {}),
        })
        map[e.entry_date] = { key: e.entry_date, dateLabel: label, spent: 0, items: [] }
      }
      map[e.entry_date].items.push(e)
    })
    const groups = Object.values(map).sort((a, b) => b.key.localeCompare(a.key))
    for (const g of groups) g.spent = spentOf(g.items)
    return groups
  }, [visibleEntries, searching, scope])

  const totals = useMemo(() => summarize(visibleEntries), [visibleEntries])

  const periodLabel = scope === 'all'
    ? tr('All time')
    : scope === 'week'
      ? formatWeekRange(weekOffset, t.money.weekRange)
      : new Date(year, month, 1).toLocaleDateString(appLocale(), { month: 'long', year: 'numeric' })
  const previousName = scope === 'week'
    ? tr('last week')
    : new Date(year, month - 1, 1).toLocaleDateString(appLocale(), { month: 'long' })
  // A finished month gets its recap; early in a month, a banner points to last month's
  const viewedMonth = `${year}-${String(month + 1).padStart(2, '0')}`
  const pastMonth = scope === 'month' && (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth()))
  const lastMonth = previousMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
  const showBanner = scope === 'month' && atCurrent && !searching && now.getDate() <= 7 && previousCount > 0 && !recapDismissed
  useEffect(() => { setRecapDismissed(recapSeen(lastMonth)) }, [lastMonth])
  useEffect(() => {
    if (pastMonth && viewedMonth === lastMonth) { markRecapSeen(lastMonth); setRecapDismissed(true) }
  }, [pastMonth, viewedMonth, lastMonth])
  const current = range()
  function openRecap() { stepPeriod(-1) }
  function dismissRecap() { markRecapSeen(lastMonth); setRecapDismissed(true) }

  const comparison = !searching && previousSpent !== null && (totals.spent > 0 || previousSpent > 0)
    ? compareSpending(totals.spent, previousSpent)
    : null

  return (
    <div className="flex flex-col gap-4">
      {/* Period: Month, Week or All, then step through with the arrows */}
      <div className="space-y-2">
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          {(['month', 'week', 'all'] as const).map(s => (
            <button
              key={s}
              onClick={() => setScope(s)}
              aria-pressed={scope === s}
              className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${scope === s ? 'bg-background text-foreground shadow' : 'text-muted-foreground'}`}
            >
              {s === 'all' ? t.all : s === 'week' ? t.money.week : t.money.month}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {scope !== 'all' && (
            <button onClick={() => stepPeriod(-1)} aria-label={tr('Previous period')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted active:scale-90">
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-sm font-bold capitalize">{periodLabel}</p>
            {!atCurrent && (
              <button onClick={backToNow} className="text-[11px] font-bold text-violet-600 dark:text-violet-400">
                {scope === 'week' ? t.planner.thisWeek : tr('This month')}
              </button>
            )}
          </div>
          {scope !== 'all' && (
            <button onClick={() => stepPeriod(1)} aria-label={tr('Next period')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted active:scale-90">
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {showBanner && <RecapBanner month={lastMonth} onOpen={openRecap} onDismiss={dismissRecap} />}

      {scope !== 'all' && atCurrent && !searching && current && (
        <SafeToSpend scope={scope} start={toLocalDateKey(current.start)} end={toLocalDateKey(current.end)} entries={entries} format={format} />
      )}

      {/* Search (every period) and export */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t.money.searchPlaceholder}
            className="rounded-xl pl-9 pr-9 text-[16px]"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} aria-label={tr('Clear')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={exportToExcel}
          disabled={visibleEntries.length === 0}
          aria-label={t.money.export}
          title={t.money.export}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border bg-background text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>
      {searching && <p className="-mt-2 px-1 text-[11px] text-muted-foreground">{tr('Searching every period')}</p>}

      {/* Totals: earned, spent, saved and what's left */}
      {visibleEntries.length > 0 && (
        <div className="rounded-2xl border bg-card p-3">
          <div className="grid grid-cols-4 gap-1 text-center">
            {([
              [t.money.income, totals.income, 'text-green-600 dark:text-green-400'],
              [t.money.spentTotal, totals.spent, 'text-red-600 dark:text-red-400'],
              [t.money.savedTotal, totals.saved, 'text-amber-600 dark:text-amber-400'],
              [t.money.leftTotal, totals.left, totals.left >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'],
            ] as const).map(([label, value, color]) => (
              <div key={label} className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className={`mt-0.5 truncate text-sm font-black tabular-nums ${color}`}>{format(value)}</p>
              </div>
            ))}
          </div>
          {comparison && (
            <p className="mt-2.5 flex items-center justify-center gap-1.5 border-t pt-2.5 text-xs font-semibold text-muted-foreground">
              {comparison.direction === 'less' ? <TrendingDown className="h-3.5 w-3.5 text-green-600" /> : comparison.direction === 'more' ? <TrendingUp className="h-3.5 w-3.5 text-red-500" /> : null}
              {comparison.direction === 'same'
                ? tr('Spent the same as {period}', { period: previousName })
                : comparison.direction === 'less'
                  ? tr('{amount} less spent than {period}', { amount: format(comparison.diff), period: previousName })
                  : tr('{amount} more spent than {period}', { amount: format(comparison.diff), period: previousName })}
            </p>
          )}
          {totals.saved !== 0 && (
            <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
              <PiggyBank className="h-3 w-3" /> {tr('Money moved to savings is not counted as spending.')}
            </p>
          )}
          {totals.debts !== 0 && (
            <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
              <HandCoins className="h-3 w-3" />
              {totals.debts > 0
                ? tr('{amount} went to debts, not counted as spending.', { amount: format(totals.debts) })
                : tr('{amount} came in from debts (borrowed or paid back to you), not counted as income.', { amount: format(-totals.debts) })}
            </p>
          )}
        </div>
      )}

      {pastMonth && !searching && entries.length > 0 && <MonthRecapCard month={viewedMonth} entries={entries} format={format} />}

      {/* Entries, by day, each day with what was spent */}
      {grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-600">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
            <span className="text-3xl">💰</span>
          </div>
          <p className="text-sm font-medium">{searching && !allEntries ? tr('Searching…') : t.money.noEntries}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(group => (
            <div key={group.key}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{group.dateLabel}</h3>
                {group.spent > 0 && (
                  <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
                    {tr('Spent {amount}', { amount: format(group.spent) })}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {group.items.map(e => {
                  const accent = getEntryAccent(e)
                  return (
                    <button
                      key={e.id}
                      onClick={() => setEditingEntry(e)}
                      aria-label={tr('Edit {title}', { title: e.title })}
                      className={`flex w-full items-center gap-3 overflow-hidden rounded-xl border border-slate-200/80 bg-white p-3.5 text-left transition active:scale-[0.99] dark:border-slate-800/80 dark:bg-slate-900 ${accent.border}`}
                    >
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg ${accent.icon}`}>
                        {e.money_categories?.icon ?? (isDebtEntry(e) ? '🤝' : '💰')}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">{e.title}</div>
                        <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {isDebtEntry(e)
                            ? debtEntryLabel(e, debtNames, tr)
                            : <>
                                {e.money_categories?.name ? tr(e.money_categories.name) : t.money.uncategorized}
                                {isSavingsEntry(e) && <> · {e.type === 'income' ? tr('from savings') : tr('to savings')}</>}
                              </>}
                        </div>
                      </div>
                      <div className={`shrink-0 text-sm font-semibold tabular-nums ${accent.amount}`}>
                        {accent.sign}{format(e.amount)}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <MoneyAddModal open={open} onClose={() => setOpen(false)} onAdded={fetchEntries} />

      <MoneyEditModal
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
        onUpdated={fetchEntries}
        onDelete={deleteEntry}
      />
    </div>
  )
}
