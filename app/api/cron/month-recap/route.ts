import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { notify } from '@/lib/push-notifications'
import { translate, type Language } from '@/lib/i18n'
import { currencies } from '@/lib/currencies'
import { formatMoney } from '@/lib/money/format'
import { monthRange, monthRecap, previousMonth, type RecapBudget, type RecapEntry } from '@/lib/money/recap'
import { paidOffIn, type Debt } from '@/lib/money/debts'

// The 1st of the month: everyone who logged money last month gets a short recap
// (spent, saved, where most of it went, how it went against the budget). Tapping it
// opens that month in the Log, with the full recap card. Called by GitHub Actions.
//
// It runs every morning but only sends in the first 3 days of a month (UTC), so a
// skipped GitHub run on the 1st is caught up the next day, and a manual run of
// every job mid-month sends nothing (?force=1 overrides). Never twice for a month.

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const force = new URL(request.url).searchParams.get('force') === '1'
  if (now.getUTCDate() > 3 && !force) return NextResponse.json({ ok: true, skipped: 'only in the first 3 days of a month' })

  const thisMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const month = previousMonth(thisMonth)
  const { start, end } = monthRange(month)
  const service = createServiceClient()

  // Everyone who logged something last month, from the entries themselves
  const userIds = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await service.from('money_entries').select('user_id')
      .gte('entry_date', start).lt('entry_date', end).range(from, from + 999)
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    for (const r of data ?? []) userIds.add(r.user_id as string)
    if (!data || data.length < 1000) break
  }

  let sent = 0
  const skipped: string[] = []
  const failed: { user: string; error: string }[] = []
  for (const userId of userIds) {
    try {
      // Never twice for the same month
      const { data: already } = await service.from('notifications').select('id')
        .eq('user_id', userId).eq('type', 'money_recap').eq('data->>month', month).limit(1)
      if (already?.length) { skipped.push(userId); continue }

      const [{ data: entries }, budget, paidOff, { data: prefs }, { data: auth }] = await Promise.all([
        service.from('money_entries').select('*, money_categories(name, icon)')
          .eq('user_id', userId).gte('entry_date', start).lt('entry_date', end),
        loadBudget(service, userId, month),
        loadPaidOff(service, userId, month),
        service.from('user_preferences').select('currency').eq('user_id', userId).maybeSingle(),
        service.auth.admin.getUserById(userId),
      ])
      const recap = monthRecap(month, (entries ?? []) as unknown as RecapEntry[], budget, paidOff)
      if (recap.entries === 0) continue

      const lang: Language = auth?.user?.user_metadata?.language === 'fr' ? 'fr' : 'en'
      const locale = lang === 'fr' ? 'fr-FR' : 'en-GB'
      const t = (s: string, v?: Record<string, string>) => translate(lang, s, v)
      const symbol = currencies.find(c => c.code === prefs?.currency)?.symbol ?? '₵'
      const money = (n: number) => formatMoney(n, symbol, locale)
      const [y, m] = month.split('-').map(Number)
      const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' })

      const parts = [t('Spent {amount}', { amount: money(recap.totals.spent) })]
      if (recap.totals.saved > 0) parts.push(t('saved {amount}', { amount: money(recap.totals.saved) }))
      if (recap.top[0]) parts.push(t('most on {name}', { name: recap.top[0].name ?? t('Uncategorized') }))
      if (recap.totals.debts > 0) parts.push(t('{amount} to debts', { amount: money(recap.totals.debts) }))
      if (recap.paidOff.length) parts.push(t('paid off {list} 🎉', { list: recap.paidOff.join(', ') }))
      if (recap.budget) {
        parts.push(recap.budget.left >= 0
          ? t('within budget')
          : t('over budget by {amount}', { amount: money(-recap.budget.left) }))
      }

      await notify({
        userId,
        type: 'money_recap',
        title: t('📊 Your {month} in money', { month: name }),
        body: parts.join(' · '),
        url: `/protected/planner/day?mode=money&month=${month}`,
        data: { month },
        tag: `money-recap-${month}`,
      })
      sent++
    } catch (err) {
      failed.push({ user: userId, error: err instanceof Error ? err.message : String(err) })
    }
  }

  return NextResponse.json({ ok: failed.length === 0, month, sent, skipped: skipped.length, failed }, { status: failed.length ? 502 : 200 })
}

// Debts finished that month; none before the debts table exists
async function loadPaidOff(service: ReturnType<typeof createServiceClient>, userId: string, month: string): Promise<string[]> {
  const { data: debts, error } = await service.from('debts').select('*').eq('user_id', userId).not('closed_at', 'is', null)
  if (error || !debts?.length) return []
  const closed = (debts as Debt[]).filter(d => d.closed_at?.slice(0, 7) === month)
  if (!closed.length) return []
  const { data: entries } = await service.from('money_entries').select('amount, type, entry_date, debt_id').eq('user_id', userId).in('debt_id', closed.map(d => d.id))
  return paidOffIn(month, closed, entries ?? [], new Date().toISOString().slice(0, 10))
}

async function loadBudget(service: ReturnType<typeof createServiceClient>, userId: string, month: string): Promise<RecapBudget | null> {
  const { data: period } = await service.from('money_budget_periods').select('id, total_budget')
    .eq('user_id', userId).eq('scope', 'month').eq('period_start', `${month}-01`).maybeSingle()
  if (!period || !(Number(period.total_budget) > 0)) return null
  const [{ data: allocations }, { data: categories }] = await Promise.all([
    service.from('money_budget_allocations').select('amount, category_id').eq('user_id', userId).eq('budget_period_id', period.id),
    service.from('money_categories').select('id, name').eq('user_id', userId),
  ])
  const names = new Map((categories ?? []).map(c => [c.id as string, c.name as string]))
  return {
    total: Number(period.total_budget),
    allocations: (allocations ?? []).filter(a => a.category_id)
      .map(a => ({ category_id: a.category_id as string, amount: Number(a.amount) || 0, name: names.get(a.category_id as string) ?? '' })),
  }
}
