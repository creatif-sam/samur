import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, parseDateKey, zonedNow } from '@/lib/dates'
import { fetchRecurringRows } from '@/lib/planner/queries'
import { expandDays, taskSpan, type PlannerDayRow } from '@/lib/planner/tasks'
import { categoryName, isSpending, summarize, type EntryLike, type Totals } from '@/lib/money/summary'
import { monthRange } from '@/lib/money/recap'
import { currencies } from '@/lib/currencies'
import { formatMoney } from '@/lib/money/format'
import type { SummaryUser } from '@/lib/weekly-summary/stats'
import { translate, type Language, type Vars } from '@/lib/i18n'

// The Sunday "time and money" email: where last week's hours and money went, and
// plain, practical advice when the plan wasn't kept, nothing was planned, money
// wasn't logged or the budget is slipping. The week runs Sunday to Saturday, as
// the Goals page and weekly budgets count it.

// A missing table or column (a migration not run yet) counts as nothing
async function rows<T>(query: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  try {
    const res = await query
    return res.error ? [] : res.data ?? []
  } catch {
    return []
  }
}

export interface RoleTime { name: string; color: string; planned: number; done: number }

export interface TimeStats {
  plannedMinutes: number
  doneMinutes: number
  plannedCount: number
  doneCount: number
  byRole: RoleTime[]            // biggest first; events without a role are grouped together
  unplannedRoles: string[]      // your roles with nothing planned this week
  emptyDays: string[]           // days with nothing planned
  untickedDays: string[]        // days with a plan but nothing checked off
  workMinutes: number           // Create work sessions
  workSessions: number
  prayerMinutes: number
}

export interface MoneyStats {
  totals: Totals
  entries: number
  daysLogged: number
  top: { name: string; amount: number; share: number }[]   // up to 3 spending categories
  biggest: { title: string; amount: number; name: string | null } | null
}

export interface BudgetStatus {
  week: { total: number; spent: number } | null
  // The month containing the end of the week, up to that day
  month: { total: number; spent: number; daysPassed: number; daysInMonth: number; projected: number; weeklyAllowance: number } | null
}

export interface Advice { area: 'time' | 'money'; tone: 'good' | 'warn' | 'bad'; text: string; action?: string }

export interface TimeMoneyData {
  displayName: string
  language: Language
  weekStart: string
  weekEnd: string
  days: string[]
  symbol: string
  time: TimeStats
  timeBefore: TimeStats
  money: MoneyStats
  moneyBefore: MoneyStats
  budget: BudgetStatus
  advice: Advice[]
}

type Svc = SupabaseClient

// The last full Sunday-to-Saturday week before `today`
export function lastFullWeek(today: string) {
  const weekEnd = addDays(today, -(parseDateKey(today).getDay() + 1))
  return { weekStart: addDays(weekEnd, -6), weekEnd }
}

const minutesOf = (t: { start: string; end: string }) => {
  if (!t.start || !t.end) return 0
  const { start, end } = taskSpan(t)
  return Math.max(0, end - start)
}

async function collectTime(service: Svc, userId: string, from: string, to: string, roles: { id: string; name: string; color: string }[], noRole: string): Promise<TimeStats> {
  const [planner, recurring, work, prayer] = await Promise.all([
    rows<PlannerDayRow>(service.from('planner_days').select('day, user_id, tasks, completed_task_ids').eq('user_id', userId).gte('day', from).lte('day', to)),
    fetchRecurringRows(service, [userId], to).catch(() => [] as PlannerDayRow[]),
    rows<{ hours_worked: number | null }>(service.from('creative_work').select('hours_worked').eq('user_id', userId).gte('work_date', from).lte('work_date', to)),
    rows<{ duration_seconds: number | null }>(service.from('prayer_sessions').select('duration_seconds').eq('user_id', userId).eq('completed', true).gte('date', from).lte('date', to)),
  ])

  const days = expandDays({ userId, rows: planner, recurringRows: recurring, from, to })
  const roleById = new Map(roles.map(r => [r.id, r]))
  const byRole = new Map<string, RoleTime>()
  let plannedMinutes = 0, doneMinutes = 0, plannedCount = 0, doneCount = 0
  const emptyDays: string[] = []
  const untickedDays: string[] = []

  for (const d of days) {
    if (d.tasks.length === 0) { emptyDays.push(d.day); continue }
    if (!d.tasks.some(t => t.completed)) untickedDays.push(d.day)
    for (const t of d.tasks) {
      const mins = minutesOf(t)
      plannedMinutes += mins
      plannedCount++
      if (t.completed) { doneMinutes += mins; doneCount++ }
      const role = t.role_id ? roleById.get(t.role_id) : undefined
      const key = role?.id ?? ''
      const row = byRole.get(key) ?? { name: role?.name ?? noRole, color: role?.color ?? '#9ca3af', planned: 0, done: 0 }
      row.planned += mins
      if (t.completed) row.done += mins
      byRole.set(key, row)
    }
  }

  return {
    plannedMinutes,
    doneMinutes,
    plannedCount,
    doneCount,
    byRole: [...byRole.values()].sort((a, b) => b.planned - a.planned),
    unplannedRoles: roles.filter(r => !byRole.has(r.id)).map(r => r.name),
    emptyDays,
    untickedDays,
    workMinutes: Math.round(work.reduce((a, w) => a + (Number(w.hours_worked) || 0) * 60, 0)),
    workSessions: work.length,
    prayerMinutes: Math.round(prayer.reduce((a, p) => a + (p.duration_seconds ?? 0), 0) / 60),
  }
}

type Entry = EntryLike & { title: string; category_id?: string | null }

function moneyStats(entries: Entry[], uncategorized: string): MoneyStats {
  const totals = summarize(entries)
  const spending = entries.filter(isSpending)
  const byCat = new Map<string, number>()
  for (const e of spending) {
    const name = categoryName(e) ?? uncategorized
    byCat.set(name, (byCat.get(name) ?? 0) + (Number(e.amount) || 0))
  }
  const biggest = spending.reduce<Entry | null>((best, e) => (!best || Number(e.amount) > Number(best.amount) ? e : best), null)
  return {
    totals,
    entries: entries.length,
    daysLogged: new Set(entries.map(e => e.entry_date)).size,
    top: [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100, share: totals.spent > 0 ? amount / totals.spent : 0 })),
    biggest: biggest ? { title: biggest.title, amount: Number(biggest.amount), name: categoryName(biggest) } : null,
  }
}

async function budgetTotal(service: Svc, userId: string, scope: 'week' | 'month', start: string) {
  const found = await rows<{ total_budget: number | null }>(
    service.from('money_budget_periods').select('total_budget').eq('user_id', userId).eq('scope', scope).eq('period_start', start).limit(1),
  )
  const total = Number(found[0]?.total_budget)
  return total > 0 ? total : null
}

// ── Formatting, in the reader's language ────────────────────────────────────

export type Tr = (text: string, vars?: Vars) => string

export function translator(lang: Language): Tr {
  return (text, vars) => translate(lang, text, vars)
}

export const localeOf = (lang: Language) => (lang === 'fr' ? 'fr-FR' : 'en-GB')

// "1h 30m" in English, "1 h 30" in French
export function fmtMinutes(mins: number, lang: Language) {
  const m = Math.round(mins)
  const hrs = Math.floor(m / 60)
  const rest = m % 60
  if (lang === 'fr') return m < 60 ? `${m} min` : rest ? `${hrs} h ${String(rest).padStart(2, '0')}` : `${hrs} h`
  return m < 60 ? `${m}m` : rest ? `${hrs}h ${rest}m` : `${hrs}h`
}

// "49%" in English, "49 %" in French
export const fmtPct = (n: number, lang: Language) => (lang === 'fr' ? `${n} %` : `${n}%`)

// ── Advice: honest and practical, one action each ──────────────────────────

export function buildAdvice(d: Omit<TimeMoneyData, 'advice'>, money: (n: number) => string, tr: Tr): Advice[] {
  const out: Advice[] = []
  const t = d.time
  const total = d.days.length
  const lang = d.language
  const h = (mins: number) => fmtMinutes(mins, lang)
  const pctOf = (n: number) => fmtPct(n, lang)
  const dayNames = (keys: string[]) => keys.map(k => parseDateKey(k).toLocaleDateString(localeOf(lang), { weekday: 'short' })).join(', ')
  const list = (names: string[]) => (names.length <= 3 ? names.join(', ') : tr('{list} and {n} more', { list: names.slice(0, 3).join(', '), n: names.length - 3 }))

  // Time
  if (t.plannedCount === 0) {
    out.push({
      area: 'time', tone: 'bad',
      text: tr('You planned nothing this week. A week without a plan gets spent on whatever is loudest.'),
      action: tr('Tonight, put three things in Monday’s planner, each with a start and an end time.'),
    })
  } else {
    const rate = t.doneCount / t.plannedCount
    const pct = pctOf(Math.round(rate * 100))
    if (t.doneCount === 0) {
      out.push({
        area: 'time', tone: 'bad',
        text: tr('You planned {n} {n:event|events} ({time}) and checked off none. Either they didn’t happen, or you aren’t ticking them off, and both hide the truth from you.', { n: t.plannedCount, time: h(t.plannedMinutes) }),
        action: tr('Tick each event the moment you finish it. If one didn’t happen, move it or delete it the same day.'),
      })
    } else if (rate < 0.5) {
      out.push({
        area: 'time', tone: 'bad',
        text: tr('You checked off {done} of {n} events ({pct}). That is a plan you are not keeping.', { done: t.doneCount, n: t.plannedCount, pct }),
        action: tr('Plan less next week: only what you will really do, and tick it off as you go.'),
      })
    } else if (rate < 0.8) {
      out.push({
        area: 'time', tone: 'warn',
        text: tr('You did {pct} of what you planned ({done} of {planned}). Decent, but not done.', { pct, done: h(t.doneMinutes), planned: h(t.plannedMinutes) }),
        action: tr('Look at what slipped and give it a fixed time slot early in the week.'),
      })
    } else {
      out.push({ area: 'time', tone: 'good', text: tr('You kept {pct} of your plan ({done} of {planned}). Keep the same rhythm.', { pct, done: h(t.doneMinutes), planned: h(t.plannedMinutes) }) })
    }

    if (t.emptyDays.length >= 2) {
      out.push({
        area: 'time', tone: 'warn',
        text: tr('{n} of {total} days had no plan at all ({days}).', { n: t.emptyDays.length, total, days: dayNames(t.emptyDays) }),
        action: tr('Take five minutes each evening to plan the next day.'),
      })
    }
    if (t.doneCount > 0 && t.untickedDays.length >= 2) {
      out.push({ area: 'time', tone: 'warn', text: tr('On {days} you had a plan but checked nothing off.', { days: dayNames(t.untickedDays) }) })
    }
    if (t.unplannedRoles.length > 0) {
      out.push({
        area: 'time', tone: 'warn',
        text: tr('No time planned for {list}.', { list: list(t.unplannedRoles) }),
        action: tr('Give each of your roles at least one slot next week.'),
      })
    }
  }

  // Money
  const m = d.money
  if (m.entries === 0) {
    out.push({
      area: 'money', tone: 'bad',
      text: tr('You logged no money this week. If you truly spent nothing, well done. If not, you can’t manage what you don’t write down.'),
      action: tr('Log each expense the same day. It takes ten seconds.'),
    })
  } else {
    if (m.daysLogged <= 2) {
      out.push({
        area: 'money', tone: 'warn',
        text: tr('You logged money on only {n} of {total} days, so some spending is probably missing.', { n: m.daysLogged, total }),
        action: tr('Log as you spend, not at the end of the week.'),
      })
    }
    const before = d.moneyBefore.totals.spent
    if (before > 0 && m.totals.spent > before * 1.25 && m.totals.spent - before >= 1) {
      const amount = money(m.totals.spent - before)
      out.push({
        area: 'money', tone: 'warn',
        text: m.top[0]
          ? tr('You spent {amount} more than the week before, most of it on {name}.', { amount, name: m.top[0].name })
          : tr('You spent {amount} more than the week before.', { amount }),
      })
    }
  }

  const b = d.budget
  if (b.week) {
    if (b.week.spent > b.week.total) {
      out.push({
        area: 'money', tone: 'bad',
        text: tr('You went {amount} over your weekly budget of {budget}.', { amount: money(b.week.spent - b.week.total), budget: money(b.week.total) }),
        action: m.top[0]
          ? tr('Set a firm limit for {name} next week and check it before you spend.', { name: m.top[0].name })
          : tr('Check your budget before each purchase next week.'),
      })
    } else if (m.entries > 0) {
      out.push({ area: 'money', tone: 'good', text: tr('You stayed within your weekly budget, with {amount} to spare.', { amount: money(b.week.total - b.week.spent) }) })
    }
  }
  if (b.month) {
    const left = b.month.total - b.month.spent
    if (left < 0) {
      out.push({
        area: 'money', tone: 'bad',
        text: tr('You are already {amount} over this month’s budget of {budget}.', { amount: money(-left), budget: money(b.month.total) }),
        action: tr('Spend only on needs until the month ends.'),
      })
    } else if (b.month.daysPassed >= 7 && b.month.projected > b.month.total * 1.05) {
      out.push({
        area: 'money', tone: 'warn',
        text: tr('At this pace you will spend about {amount} this month, against a budget of {budget}.', { amount: money(b.month.projected), budget: money(b.month.total) }),
        action: tr('Keep next week under {amount} to finish on budget.', { amount: money(b.month.weeklyAllowance) }),
      })
    } else if (!b.week && m.entries > 0) {
      out.push({ area: 'money', tone: 'good', text: tr('You are on track for this month’s budget, with {amount} left.', { amount: money(left) }) })
    }
  }
  if (!b.week && !b.month && m.entries > 0) {
    out.push({
      area: 'money', tone: 'warn',
      text: tr('You have no budget set, so there is no line telling you when it’s too much.'),
      action: tr('Set a monthly budget in Money → Budget.'),
    })
  }

  return out
}

// ── Collect ─────────────────────────────────────────────────────────────────

export async function collectTimeMoney(service: Svc, user: SummaryUser, now = new Date()): Promise<TimeMoneyData> {
  const language: Language = user.user_metadata?.language === 'fr' ? 'fr' : 'en'
  const tr = translator(language)
  const timeZone = user.user_metadata?.timezone as string | undefined
  const today = zonedNow(timeZone, now).dateKey
  const { weekStart, weekEnd } = lastFullWeek(today)
  const prevStart = addDays(weekStart, -7)
  const prevEnd = addDays(weekStart, -1)
  const month = weekEnd.slice(0, 7)
  const monthStart = monthRange(month).start
  const earliest = monthStart < prevStart ? monthStart : prevStart

  const [roles, entries, prefs, weekBudget, monthBudget] = await Promise.all([
    rows<{ id: string; name: string; color: string | null; is_archived: boolean | null }>(
      service.from('roles').select('id, name, color, is_archived').eq('owner_id', user.id),
    ),
    rows<Entry>(service.from('money_entries').select('title, amount, type, entry_date, debt_id, category_id, money_categories(name)')
      .eq('user_id', user.id).gte('entry_date', earliest).lte('entry_date', weekEnd)),
    rows<{ currency: string | null }>(service.from('user_preferences').select('currency').eq('user_id', user.id).limit(1)),
    budgetTotal(service, user.id, 'week', weekStart),
    budgetTotal(service, user.id, 'month', monthStart),
  ])

  const activeRoles = roles.filter(r => !r.is_archived).map(r => ({ id: r.id, name: r.name, color: r.color ?? '#7c3aed' }))
  const noRole = tr('No role')
  const [time, timeBefore] = await Promise.all([
    collectTime(service, user.id, weekStart, weekEnd, activeRoles, noRole),
    collectTime(service, user.id, prevStart, prevEnd, activeRoles, noRole),
  ])

  const uncategorized = tr('Uncategorized')
  const between = (from: string, to: string) => entries.filter(e => e.entry_date >= from && e.entry_date <= to)
  const money = moneyStats(between(weekStart, weekEnd), uncategorized)
  const moneyBefore = moneyStats(between(prevStart, prevEnd), uncategorized)

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  let monthStatus: BudgetStatus['month'] = null
  if (monthBudget) {
    const spent = summarize(between(monthStart, weekEnd)).spent
    const daysPassed = Number(weekEnd.slice(8, 10))
    const [y, mo] = month.split('-').map(Number)
    const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate()
    const remaining = daysInMonth - daysPassed
    monthStatus = {
      total: monthBudget,
      spent,
      daysPassed,
      daysInMonth,
      projected: Math.round((spent / Math.max(daysPassed, 1)) * daysInMonth * 100) / 100,
      weeklyAllowance: remaining > 0 ? Math.max(0, Math.floor(((monthBudget - spent) / remaining) * 7)) : 0,
    }
  }

  const symbol = currencies.find(c => c.code === prefs[0]?.currency)?.symbol ?? '₵'
  const name =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    (user.email ?? 'friend').split('@')[0]

  const base = {
    displayName: name,
    language,
    weekStart,
    weekEnd,
    days,
    symbol,
    time,
    timeBefore,
    money,
    moneyBefore,
    budget: { week: weekBudget ? { total: weekBudget, spent: money.totals.spent } : null, month: monthStatus },
  }
  return { ...base, advice: buildAdvice(base, n => formatMoney(n, symbol, localeOf(language)), tr) }
}
