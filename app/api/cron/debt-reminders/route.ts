import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { notify } from '@/lib/push-notifications'
import { translate, type Language } from '@/lib/i18n'
import { currencies } from '@/lib/currencies'
import { formatMoney } from '@/lib/money/format'
import { zonedNow } from '@/lib/dates'
import { debtStatus, reminderFor, type Debt } from '@/lib/money/debts'

// Every morning: a reminder 3 days before a debt is due and on the day, in the
// user's own time zone. Not for debts that are paid off or closed, or (for a monthly
// payment) already paid since the last due date. Never twice for the same due date.
// Called by GitHub Actions.

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const service = createServiceClient()
  const debts: (Debt & { user_id: string })[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await service.from('debts').select('*')
      .is('closed_at', null).not('due_date', 'is', null).range(from, from + 999)
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    debts.push(...((data ?? []) as (Debt & { user_id: string })[]))
    if (!data || data.length < 1000) break
  }

  const byUser = new Map<string, (Debt & { user_id: string })[]>()
  for (const d of debts) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d])

  let sent = 0
  let skipped = 0
  const failed: { user: string; error: string }[] = []
  for (const [userId, mine] of byUser) {
    try {
      const [{ data: entries }, { data: prefs }, { data: auth }] = await Promise.all([
        service.from('money_entries').select('amount, type, entry_date, debt_id').eq('user_id', userId).in('debt_id', mine.map(d => d.id)),
        service.from('user_preferences').select('currency').eq('user_id', userId).maybeSingle(),
        service.auth.admin.getUserById(userId),
      ])
      const meta = auth?.user?.user_metadata ?? {}
      const today = zonedNow(meta.timezone as string | undefined).dateKey
      const lang: Language = meta.language === 'fr' ? 'fr' : 'en'
      const t = (s: string, v?: Record<string, string | number>) => translate(lang, s, v)
      const symbol = currencies.find(c => c.code === prefs?.currency)?.symbol ?? '₵'
      const money = (n: number) => formatMoney(n, symbol, lang === 'fr' ? 'fr-FR' : 'en-GB')

      for (const debt of mine) {
        const due = reminderFor(debt, entries ?? [], today)
        if (!due) continue
        const key = `debt:${debt.id}:${due.due}`
        const { data: already } = await service.from('notifications').select('id')
          .eq('user_id', userId).eq('type', 'debt_due').eq('data->>key', key).limit(1)
        if (already?.length) { skipped++; continue }

        const { balance } = debtStatus(debt, entries ?? [], today)
        const usual = Number(debt.monthly_payment) > 0 ? Math.min(Number(debt.monthly_payment), balance) : balance
        const owe = debt.direction === 'owe'
        const title = owe
          ? (due.days === 0 ? t('💳 {name} is due today', { name: debt.name }) : t('💳 {name} is due in 3 days', { name: debt.name }))
          : (due.days === 0 ? t('🤝 {name}: money due back today', { name: debt.name }) : t('🤝 {name}: money due back in 3 days', { name: debt.name }))
        const body = owe
          ? t('{amount} to pay · {left} left in all', { amount: money(usual), left: money(balance) })
          : t('{amount} expected · {left} left in all', { amount: money(usual), left: money(balance) })
        await notify({
          userId,
          type: 'debt_due',
          title,
          body,
          url: '/protected/planner/day?mode=money&tab=debts',
          data: { key, debt_id: debt.id, due: due.due },
          tag: key,
        })
        sent++
      }
    } catch (err) {
      failed.push({ user: userId, error: err instanceof Error ? err.message : String(err) })
    }
  }

  return NextResponse.json({ ok: failed.length === 0, sent, skipped, failed }, { status: failed.length ? 502 : 200 })
}
