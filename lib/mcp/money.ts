import { addDays, parseDateKey } from '@/lib/dates'
import { currencies } from '@/lib/currencies'
import { translate } from '@/lib/i18n'
import { debtOverview, debtStatus, paidOffIn, paymentType, startType, type Debt, type DebtDirection } from '@/lib/money/debts'
import { monthRange, monthRecap, previousMonth, type RecapEntry } from '@/lib/money/recap'
import { safeToSpend } from '@/lib/money/safeToSpend'
import { categoryName, categoryUsage, compareSpending, isDebtEntry, isSavingsCategory, isSavingsEntry, isSpending, summarize, type MoneyType } from '@/lib/money/summary'
import { CalendarError, localNow, type CalendarUser } from './calendar'

// What a connected AI app can do with Money: the same entries, categories, budgets and debts,
// and the same rules, as the Money tab of the planner, for the signed-in user only.
// Savings categories and debt payments are not spending (see lib/money/summary.ts).

const round = (n: number) => Math.round(n * 100) / 100
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null)

// The currency comes from the profile, copied into the sign-in (see TimezoneSync)
export function currencyOf(user: Pick<CalendarUser, 'currency'>) {
  const c = currencies.find(x => x.code === user.currency)
  return c ? { code: c.code, symbol: c.symbol } : null
}

const tr = (user: CalendarUser, text: string, vars?: Record<string, string>) => translate(user.language === 'fr' ? 'fr' : 'en', text, vars)

function fail(error: { message?: string } | null, what: string): never {
  console.error(`Money tool could not ${what}:`, error?.message)
  throw new Error(error?.message ?? what)
}

// ---------- periods ----------

export type Scope = 'month' | 'week'
export interface Period { scope: Scope; start: string; end: string } // end not included

function checkDay(day: string) {
  if (addDays(day, 0) !== day) throw new CalendarError(`${day} is not a real date.`)
}

function checkMonth(month: string) {
  const m = Number(month.slice(5, 7))
  if (!/^\d{4}-\d{2}$/.test(month) || m < 1 || m > 12) throw new CalendarError(`${month} is not a month. Use YYYY-MM.`)
}

// The budget's month, or its week from Sunday to Saturday, as in the Money tab
export function periodOf(scope: Scope, date: string): Period {
  checkDay(date)
  if (scope === 'month') {
    const { start, end } = monthRange(date.slice(0, 7))
    return { scope, start, end }
  }
  const start = addDays(date, -parseDateKey(date).getDay())
  return { scope, start, end: addDays(start, 7) }
}

const previousPeriod = (p: Period): Period =>
  p.scope === 'month' ? periodOf('month', addDays(p.start, -1)) : periodOf('week', addDays(p.start, -7))

const shown = (p: Period) => ({ scope: p.scope, from: p.start, to: addDays(p.end, -1) })

// ---------- reading ----------

type Row = {
  id: string; title: string; amount: number; type: MoneyType; category_id: string | null
  entry_date: string; debt_id: string | null; created_at?: string
  money_categories?: { name?: string | null; icon?: string | null } | null
}
type Category = { id: string; name: string; icon: string | null }

const ENTRY_COLUMNS = 'id, title, amount, type, category_id, entry_date, debt_id, created_at, money_categories(name, icon)'

async function loadEntries(user: CalendarUser, from?: string, to?: string) {
  let query = user.supabase.from('money_entries').select(ENTRY_COLUMNS).eq('user_id', user.userId)
  if (from) query = query.gte('entry_date', from)
  if (to) query = query.lt('entry_date', to)
  const { data, error } = await query.order('entry_date', { ascending: false }).order('created_at', { ascending: false })
  if (error) fail(error, 'read the money log')
  return ((data ?? []) as unknown as Row[]).map(r => ({ ...r, amount: Number(r.amount) || 0 }))
}

async function loadCategories(user: CalendarUser): Promise<Category[]> {
  const { data, error } = await user.supabase.from('money_categories').select('id, name, icon').eq('user_id', user.userId).order('name')
  if (error) fail(error, 'read the categories')
  return (data ?? []) as Category[]
}

async function loadDebts(user: CalendarUser): Promise<Debt[]> {
  const { data, error } = await user.supabase.from('debts').select('*').eq('user_id', user.userId).order('created_at', { ascending: true })
  if (error) fail(error, 'read the debts')
  return (data ?? []).map(r => ({ ...r, total: Number(r.total), monthly_payment: r.monthly_payment === null ? null : Number(r.monthly_payment) })) as Debt[]
}

async function loadDebtEntries(user: CalendarUser, debtIds?: string[]) {
  let query = user.supabase.from('money_entries').select('id, title, amount, type, entry_date, debt_id').eq('user_id', user.userId)
  query = debtIds ? query.in('debt_id', debtIds) : query.not('debt_id', 'is', null)
  const { data, error } = await query
  if (error) fail(error, 'read the debt payments')
  return (data ?? []).map(r => ({ ...r, amount: Number(r.amount) || 0 })) as { id: string; title: string; amount: number; type: MoneyType; entry_date: string; debt_id: string }[]
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

// A category by its id or its name (any case, accents or not)
function findCategory(categories: Category[], wanted: string) {
  const byId = categories.find(c => c.id === wanted)
  if (byId) return byId
  const name = fold(wanted)
  const found = categories.find(c => fold(c.name) === name)
  if (found) return found
  const names = categories.map(c => c.name).join(', ') || 'none yet'
  throw new CalendarError(`There is no category called "${wanted}". The categories are: ${names}. Add one with add_money_category first if it is new.`)
}

// "none" (or empty) means no category
const noCategory = (wanted: string) => ['', 'none', 'no category', 'uncategorized', 'uncategorised'].includes(fold(wanted))

function kindOf(e: Row): 'spending' | 'income' | 'savings' | 'debt' {
  if (isDebtEntry(e)) return 'debt'
  if (isSavingsEntry(e)) return 'savings'
  return e.type === 'income' ? 'income' : 'spending'
}

const entryOut = (e: Row, debtNames: Map<string, string>) => ({
  id: e.id,
  date: e.entry_date,
  title: e.title,
  amount: round(Number(e.amount)),
  type: e.type,
  category: e.money_categories?.name ?? null,
  counts_as: kindOf(e),
  ...(e.debt_id ? { debt: debtNames.get(e.debt_id) ?? null, debt_id: e.debt_id } : {}),
})

async function debtNameMap(user: CalendarUser, rows: Row[]) {
  const ids = [...new Set(rows.map(r => r.debt_id).filter((x): x is string => !!x))]
  if (!ids.length) return new Map<string, string>()
  const { data } = await user.supabase.from('debts').select('id, name').eq('user_id', user.userId).in('id', ids)
  return new Map((data ?? []).map(d => [d.id as string, d.name as string]))
}

// ---------- budgets ----------

async function loadBudget(user: CalendarUser, period: Period) {
  const { data, error } = await user.supabase.from('money_budget_periods').select('id, total_budget')
    .eq('user_id', user.userId).eq('scope', period.scope).eq('period_start', period.start).maybeSingle()
  if (error) fail(error, 'read the budget')
  if (!data) return null
  const { data: lines, error: linesError } = await user.supabase.from('money_budget_allocations').select('amount, category_id')
    .eq('user_id', user.userId).eq('budget_period_id', data.id)
  if (linesError) fail(linesError, 'read the budget')
  return {
    id: data.id as string,
    total: Number(data.total_budget) || 0,
    lines: (lines ?? []).map(l => ({ category_id: l.category_id as string, amount: Number(l.amount) || 0 })),
  }
}

// How a budget stands: what's spent of it, and per category
function budgetStatus(budget: NonNullable<Awaited<ReturnType<typeof loadBudget>>>, entries: Row[], categories: Category[]) {
  const spending = entries.filter(isSpending)
  const spent = round(spending.reduce((s, e) => s + Number(e.amount), 0))
  const names = new Map(categories.map(c => [c.id, c.name]))
  return {
    total: round(budget.total),
    spent,
    left: round(budget.total - spent),
    used_percent: percent(spent, budget.total),
    categories: budget.lines
      .filter(l => l.amount > 0)
      .map(l => {
        const s = round(spending.filter(e => e.category_id === l.category_id).reduce((sum, e) => sum + Number(e.amount), 0))
        return { category: names.get(l.category_id) ?? null, budget: round(l.amount), spent: s, left: round(l.amount - s) }
      }),
  }
}

// ---------- the tools ----------

export async function getMoneySummary(user: CalendarUser, input: { period?: Scope; date?: string }) {
  const now = localNow(user)
  const period = periodOf(input.period ?? 'month', input.date ?? now.today)
  const before = previousPeriod(period)
  const [entries, previous, categories, budget] = await Promise.all([
    loadEntries(user, period.start, period.end),
    loadEntries(user, before.start, before.end),
    loadCategories(user),
    loadBudget(user, period),
  ])
  const totals = summarize(entries)

  // Where the money went, biggest first; entries without a category grouped together
  const byCategory = new Map<string, number>()
  for (const e of entries.filter(isSpending)) {
    const key = categoryName(e) ?? ''
    byCategory.set(key, (byCategory.get(key) ?? 0) + Number(e.amount))
  }
  const spending = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount]) => ({ category: name || null, amount: round(amount), share_percent: percent(amount, totals.spent) }))

  const status = budget && budget.total > 0 ? budgetStatus(budget, entries, categories) : null
  const safe = budget && budget.total > 0 ? safeToSpend(budget.total, entries, now.today, period.start, period.end) : null
  const change = compareSpending(totals.spent, summarize(previous).spent)

  return {
    currency: currencyOf(user),
    period: shown(period),
    totals,
    entries: entries.length,
    spending_by_category: spending,
    budget: status,
    safe_to_spend: safe && {
      today: safe.today,
      per_day: safe.daily,
      days_left: safe.daysLeft,
      per_day_from_tomorrow: safe.nextDaily,
    },
    compared_with_previous: { from: before.start, to: addDays(before.end, -1), spent_then: summarize(previous).spent, ...change },
    note: 'Money put into a savings category and money towards a debt are not spending; they show as saved and debts.',
  }
}

export async function listMoneyEntries(user: CalendarUser, input: { from?: string; to?: string; search?: string; type?: MoneyType; category?: string; limit?: number }) {
  const now = localNow(user)
  const searching = !!input.search?.trim()
  // Without dates: this month, or every month when searching
  const month = periodOf('month', now.today)
  const from = input.from ?? (searching ? undefined : month.start)
  const to = input.to ?? (searching ? undefined : addDays(month.end, -1))
  if (from) checkDay(from)
  if (to) checkDay(to)
  if (from && to && to < from) throw new CalendarError('The last day comes before the first day.')

  let rows = await loadEntries(user, from, to ? addDays(to, 1) : undefined)
  if (input.type) rows = rows.filter(r => r.type === input.type)
  if (input.category) {
    if (noCategory(input.category)) rows = rows.filter(r => !r.category_id)
    else {
      const c = findCategory(await loadCategories(user), input.category)
      rows = rows.filter(r => r.category_id === c.id)
    }
  }
  if (searching) {
    const words = fold(input.search!)
    rows = rows.filter(r => fold(r.title).includes(words) || fold(r.money_categories?.name ?? '').includes(words))
  }
  const limit = input.limit ?? 50
  const names = await debtNameMap(user, rows)
  return {
    currency: currencyOf(user),
    from: from ?? null,
    to: to ?? null,
    found: rows.length,
    shown: Math.min(rows.length, limit),
    totals: summarize(rows),
    entries: rows.slice(0, limit).map(r => entryOut(r, names)),
  }
}

// What the month's budget looks like after a change, so the app can say how it stands
async function monthAfter(user: CalendarUser, date: string) {
  const period = periodOf('month', date)
  const [entries, categories, budget] = await Promise.all([loadEntries(user, period.start, period.end), loadCategories(user), loadBudget(user, period)])
  return budget && budget.total > 0 ? { month: period.start.slice(0, 7), ...budgetStatus(budget, entries, categories) } : null
}

export interface EntryInput { title: string; amount: number; type: MoneyType; date?: string; category?: string }

export async function addMoneyEntry(user: CalendarUser, input: EntryInput) {
  const date = input.date ?? localNow(user).today
  checkDay(date)
  let categoryId: string | null = null
  if (input.category && !noCategory(input.category)) categoryId = findCategory(await loadCategories(user), input.category).id

  const { data, error } = await user.supabase.from('money_entries').insert({
    user_id: user.userId, title: input.title, amount: round(input.amount), type: input.type, category_id: categoryId, entry_date: date,
  }).select(ENTRY_COLUMNS).single()
  if (error) fail(error, 'add the entry')
  return { currency: currencyOf(user), added: entryOut(data as unknown as Row, new Map()), budget_this_month: await monthAfter(user, date) }
}

async function ownEntry(user: CalendarUser, id: string) {
  const { data, error } = await user.supabase.from('money_entries').select(ENTRY_COLUMNS).eq('user_id', user.userId).eq('id', id).maybeSingle()
  if (error) fail(error, 'read the entry')
  if (!data) throw new CalendarError(`There is no money entry with the id ${id}. Look it up with list_money_entries.`)
  return data as unknown as Row
}

export async function updateMoneyEntry(user: CalendarUser, id: string, changes: Partial<EntryInput>) {
  const entry = await ownEntry(user, id)
  // A debt payment's type decides how the debt's balance moves, as in the app
  if (entry.debt_id && changes.type && changes.type !== entry.type) {
    throw new CalendarError('This entry is part of a debt, so it stays an ' + entry.type + '. Change the debt with the debt tools instead.')
  }
  const update: Record<string, unknown> = {}
  if (changes.title !== undefined) update.title = changes.title
  if (changes.amount !== undefined) update.amount = round(changes.amount)
  if (changes.type !== undefined) update.type = changes.type
  if (changes.date !== undefined) { checkDay(changes.date); update.entry_date = changes.date }
  if (changes.category !== undefined) {
    update.category_id = noCategory(changes.category) ? null : findCategory(await loadCategories(user), changes.category).id
  }
  if (!Object.keys(update).length) throw new CalendarError('Nothing to change: give a new title, amount, type, date or category.')

  const { data, error } = await user.supabase.from('money_entries').update(update).eq('user_id', user.userId).eq('id', id).select(ENTRY_COLUMNS).single()
  if (error) fail(error, 'change the entry')
  const row = data as unknown as Row
  return { currency: currencyOf(user), updated: entryOut(row, await debtNameMap(user, [row])), budget_this_month: await monthAfter(user, row.entry_date) }
}

export async function deleteMoneyEntry(user: CalendarUser, id: string) {
  const entry = await ownEntry(user, id)
  const names = await debtNameMap(user, [entry])
  const { error } = await user.supabase.from('money_entries').delete().eq('user_id', user.userId).eq('id', id)
  if (error) fail(error, 'delete the entry')
  return {
    currency: currencyOf(user),
    deleted: entryOut(entry, names),
    ...(entry.debt_id ? { note: 'It was a debt payment, so that debt\'s balance goes back up by the same amount.' } : {}),
  }
}

// ---------- categories ----------

export async function listMoneyCategories(user: CalendarUser) {
  const [categories, { data, error }] = await Promise.all([
    loadCategories(user),
    user.supabase.from('money_entries').select('category_id, type').eq('user_id', user.userId),
  ])
  if (error) fail(error, 'read how categories are used')
  const usage = categoryUsage((data ?? []) as { category_id: string | null; type: MoneyType }[])
  return {
    categories: categories.map(c => {
      const u = usage[c.id] ?? { income: 0, expense: 0 }
      return {
        id: c.id,
        name: c.name,
        icon: c.icon,
        entries: u.income + u.expense,
        used_for: u.income && u.expense ? 'both' : u.income ? 'income' : u.expense ? 'expenses' : 'not used yet',
        savings: isSavingsCategory(c.name),
      }
    }),
    note: 'A category whose name means savings (Savings, Épargne, Investments, Emergency fund) counts as saving, not spending.',
  }
}

export async function addMoneyCategory(user: CalendarUser, name: string, icon?: string) {
  const categories = await loadCategories(user)
  const same = categories.find(c => fold(c.name) === fold(name))
  if (same) throw new CalendarError(`There is already a category called "${same.name}".`)
  const { data, error } = await user.supabase.from('money_categories').insert({ user_id: user.userId, name, icon: icon ?? '💰' }).select('id, name, icon').single()
  if (error) fail(error, 'add the category')
  return { added: data, savings: isSavingsCategory(name) }
}

export async function updateMoneyCategory(user: CalendarUser, wanted: string, changes: { name?: string; icon?: string }) {
  const categories = await loadCategories(user)
  const category = findCategory(categories, wanted)
  if (changes.name === undefined && changes.icon === undefined) throw new CalendarError('Nothing to change: give a new name or icon.')
  if (changes.name !== undefined) {
    const same = categories.find(c => c.id !== category.id && fold(c.name) === fold(changes.name!))
    if (same) throw new CalendarError(`There is already a category called "${same.name}".`)
  }
  const { data, error } = await user.supabase.from('money_categories')
    .update({ name: changes.name ?? category.name, icon: changes.icon ?? category.icon })
    .eq('user_id', user.userId).eq('id', category.id).select('id, name, icon').single()
  if (error) fail(error, 'change the category')
  return { updated: data, savings: isSavingsCategory((data as Category).name) }
}

// Its entries stay, without a category, as in the app; its budget lines go with it
export async function deleteMoneyCategory(user: CalendarUser, wanted: string) {
  const category = findCategory(await loadCategories(user), wanted)
  const { count, error: countError } = await user.supabase.from('money_entries').select('id', { count: 'exact', head: true })
    .eq('user_id', user.userId).eq('category_id', category.id)
  if (countError) fail(countError, 'count the category\'s entries')
  if (count) {
    const { error } = await user.supabase.from('money_entries').update({ category_id: null }).eq('user_id', user.userId).eq('category_id', category.id)
    if (error) fail(error, 'keep the category\'s entries')
  }
  const { error } = await user.supabase.from('money_categories').delete().eq('user_id', user.userId).eq('id', category.id)
  if (error) fail(error, 'delete the category')
  return { deleted: { id: category.id, name: category.name }, entries_now_without_category: count ?? 0 }
}

// ---------- budgets ----------

export interface BudgetInput { period: Scope; date?: string; total?: number; categories?: { category: string; amount: number }[] }

export async function setBudget(user: CalendarUser, input: BudgetInput) {
  const period = periodOf(input.period, input.date ?? localNow(user).today)
  if (input.total === undefined && !input.categories?.length) throw new CalendarError('Give a total, an amount for some categories, or both.')
  const categories = await loadCategories(user)
  const lines = (input.categories ?? []).map(l => ({ category: findCategory(categories, l.category), amount: round(l.amount) }))

  let budget = await loadBudget(user, period)
  if (!budget) {
    const { data, error } = await user.supabase.from('money_budget_periods').insert({
      user_id: user.userId, scope: period.scope, period_start: period.start, period_end: period.end, total_budget: round(input.total ?? 0),
    }).select('id, total_budget').single()
    if (error) fail(error, 'set the budget')
    budget = { id: data.id as string, total: Number(data.total_budget) || 0, lines: [] }
  } else if (input.total !== undefined) {
    const { error } = await user.supabase.from('money_budget_periods').update({ total_budget: round(input.total) })
      .eq('user_id', user.userId).eq('id', budget.id)
    if (error) fail(error, 'set the budget')
  }

  // 0 takes a category out of the budget, as in the app
  for (const { category, amount } of lines) {
    const { error } = amount <= 0
      ? await user.supabase.from('money_budget_allocations').delete()
        .eq('user_id', user.userId).eq('budget_period_id', budget.id).eq('category_id', category.id)
      : await user.supabase.from('money_budget_allocations').upsert(
        { user_id: user.userId, budget_period_id: budget.id, category_id: category.id, amount },
        { onConflict: 'budget_period_id,category_id' },
      )
    if (error) fail(error, 'set the budget for a category')
  }

  const [fresh, entries] = await Promise.all([loadBudget(user, period), loadEntries(user, period.start, period.end)])
  const status = budgetStatus(fresh!, entries, categories)
  const shared = status.categories.reduce((s, c) => s + c.budget, 0)
  return {
    currency: currencyOf(user),
    period: shown(period),
    budget: status,
    ...(status.total > 0 && shared > status.total ? { note: `The category budgets add up to ${round(shared)}, more than the total of ${status.total}.` } : {}),
  }
}

// ---------- debts ----------

const directionText = (d: DebtDirection) => (d === 'owe' ? 'you owe it' : 'owed to you')

function debtOut(debt: Debt, entries: { amount: number; type: MoneyType; entry_date: string; debt_id: string }[], today: string) {
  const s = debtStatus(debt, entries, today)
  return {
    id: debt.id,
    name: debt.name,
    direction: debt.direction,
    meaning: directionText(debt.direction),
    person: debt.person || null,
    total: round(debt.total),
    paid: s.paid,
    left: s.balance,
    paid_percent: Math.round(s.progress * 100),
    paid_off: s.paidOff,
    closed: !!debt.closed_at,
    usual_monthly_payment: debt.monthly_payment || null,
    next_due: s.nextDue,
    days_to_due: s.daysToDue,
    overdue: s.daysToDue !== null && s.daysToDue < 0,
    paid_this_month: debt.monthly_payment ? s.paidThisCycle : undefined,
    payments: s.payments,
    last_payment: s.lastPayment,
    paid_off_by: s.payoffMonth,
    note: debt.note || null,
  }
}

async function ownDebt(user: CalendarUser, id: string) {
  const { data, error } = await user.supabase.from('debts').select('*').eq('user_id', user.userId).eq('id', id).maybeSingle()
  if (error) fail(error, 'read the debt')
  if (!data) throw new CalendarError(`There is no debt with the id ${id}. Look it up with list_debts.`)
  return { ...data, total: Number(data.total), monthly_payment: data.monthly_payment === null ? null : Number(data.monthly_payment) } as Debt
}

export async function listDebts(user: CalendarUser, includeClosed: boolean) {
  const today = localNow(user).today
  const [debts, entries] = await Promise.all([loadDebts(user), loadDebtEntries(user)])
  const shownDebts = includeClosed ? debts : debts.filter(d => !d.closed_at)
  const overview = debtOverview(debts, entries, today)
  return {
    currency: currencyOf(user),
    you_owe: overview.owe,
    owed_to_you: overview.owed,
    debts: shownDebts.map(d => debtOut(d, entries, today)),
    ...(includeClosed ? {} : { closed_not_shown: debts.length - shownDebts.length }),
  }
}

export interface DebtInput {
  direction: DebtDirection
  name: string
  person?: string
  total: number
  due_date?: string | null
  monthly_payment?: number | null
  note?: string
  started_on?: string
}

export async function addDebt(user: CalendarUser, input: DebtInput) {
  if (input.due_date) checkDay(input.due_date)
  if (input.started_on) checkDay(input.started_on)
  const fields = {
    direction: input.direction, name: input.name, person: input.person ?? '', total: round(input.total),
    due_date: input.due_date ?? null, monthly_payment: input.monthly_payment ? round(input.monthly_payment) : null, note: input.note ?? '',
  }
  const { data, error } = await user.supabase.from('debts').insert({ ...fields, user_id: user.userId }).select('*').single()
  if (error) fail(error, 'add the debt')
  const debt = { ...data, total: Number(data.total), monthly_payment: data.monthly_payment === null ? null : Number(data.monthly_payment) } as Debt

  // The money that started it, as in the app: borrowed (came in) or lent (went out)
  let startProblem: string | null = null
  if (input.started_on) {
    const { error: entryError } = await user.supabase.from('money_entries').insert({
      user_id: user.userId, debt_id: debt.id, amount: fields.total, entry_date: input.started_on, category_id: null,
      type: startType(debt),
      title: debt.direction === 'owe' ? tr(user, 'Borrowed · {name}', { name: debt.name }) : tr(user, 'Lent · {name}', { name: debt.name }),
    })
    startProblem = entryError ? 'The debt was saved, but the money it started with was not logged.' : null
    if (entryError) console.error('Money tool could not log the debt\'s start:', entryError.message)
  }
  return {
    currency: currencyOf(user),
    added: debtOut(debt, [], localNow(user).today),
    ...(input.started_on && !startProblem ? { logged: `${debt.direction === 'owe' ? 'Borrowed' : 'Lent'} money on ${input.started_on}, not counted as income or spending.` } : {}),
    ...(startProblem ? { problem: startProblem } : {}),
  }
}

export async function updateDebt(user: CalendarUser, id: string, changes: Omit<Partial<DebtInput>, 'direction' | 'started_on'>) {
  const debt = await ownDebt(user, id)
  const update: Record<string, unknown> = {}
  if (changes.name !== undefined) update.name = changes.name
  if (changes.person !== undefined) update.person = changes.person
  if (changes.total !== undefined) update.total = round(changes.total)
  if (changes.due_date !== undefined) { if (changes.due_date) checkDay(changes.due_date); update.due_date = changes.due_date }
  if (changes.monthly_payment !== undefined) update.monthly_payment = changes.monthly_payment ? round(changes.monthly_payment) : null
  if (changes.note !== undefined) update.note = changes.note
  if (!Object.keys(update).length) throw new CalendarError('Nothing to change: give a new name, person, total, due date, usual payment or note.')
  const { data, error } = await user.supabase.from('debts').update({ ...update, updated_at: new Date().toISOString() })
    .eq('user_id', user.userId).eq('id', debt.id).select('*').single()
  if (error) fail(error, 'change the debt')
  const fresh = { ...data, total: Number(data.total), monthly_payment: data.monthly_payment === null ? null : Number(data.monthly_payment) } as Debt
  return { currency: currencyOf(user), updated: debtOut(fresh, await loadDebtEntries(user, [debt.id]), localNow(user).today) }
}

export async function logDebtPayment(user: CalendarUser, id: string, amount: number, date?: string) {
  const today = localNow(user).today
  const day = date ?? today
  checkDay(day)
  const debt = await ownDebt(user, id)
  if (debt.closed_at) throw new CalendarError(`${debt.name} is closed. Reopen it with close_debt first if a payment is still due.`)
  const status = debtStatus(debt, await loadDebtEntries(user, [debt.id]), today)
  const value = round(amount)
  if (value > status.balance + 0.001) throw new CalendarError(`That is more than what is left on ${debt.name} (${status.balance}).`)

  const owe = debt.direction === 'owe'
  const { error } = await user.supabase.from('money_entries').insert({
    user_id: user.userId, debt_id: debt.id, amount: value, entry_date: day, category_id: null,
    type: paymentType(debt),
    title: owe ? tr(user, 'Payment · {name}', { name: debt.name }) : tr(user, 'Paid back · {name}', { name: debt.name }),
  })
  if (error) fail(error, 'log the payment')

  // Paid off: the debt closes itself, as in the app
  const left = round(status.balance - value)
  let closed = false
  if (left <= 0) {
    const { error: closeError } = await user.supabase.from('debts').update({ closed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('user_id', user.userId).eq('id', debt.id)
    closed = !closeError
  }
  const after = await ownDebt(user, id)
  return {
    currency: currencyOf(user),
    logged: { debt: debt.name, amount: value, date: day, as: owe ? 'a repayment (money out)' : 'money paid back to you (money in)' },
    left,
    paid_off: left <= 0,
    ...(left <= 0 ? { closed } : {}),
    debt: debtOut(after, await loadDebtEntries(user, [debt.id]), today),
  }
}

export async function closeDebt(user: CalendarUser, id: string, close: boolean) {
  const debt = await ownDebt(user, id)
  const { error } = await user.supabase.from('debts').update({ closed_at: close ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('user_id', user.userId).eq('id', debt.id)
  if (error) fail(error, close ? 'close the debt' : 'reopen the debt')
  const fresh = await ownDebt(user, id)
  return { currency: currencyOf(user), [close ? 'closed' : 'reopened']: debtOut(fresh, await loadDebtEntries(user, [debt.id]), localNow(user).today) }
}

// Its payments go with it (the database deletes them), so old months change too
export async function deleteDebt(user: CalendarUser, id: string) {
  const debt = await ownDebt(user, id)
  const payments = await loadDebtEntries(user, [debt.id])
  const { error } = await user.supabase.from('debts').delete().eq('user_id', user.userId).eq('id', debt.id)
  if (error) fail(error, 'delete the debt')
  return { deleted: { id: debt.id, name: debt.name }, entries_deleted_with_it: payments.length }
}

// ---------- the month's recap ----------

export async function getMonthRecap(user: CalendarUser, month?: string) {
  const today = localNow(user).today
  const wanted = month ?? previousMonth(today.slice(0, 7))
  checkMonth(wanted)
  const { start, end } = monthRange(wanted)
  const [entries, categories, budget, debts] = await Promise.all([
    loadEntries(user, start, end),
    loadCategories(user),
    loadBudget(user, { scope: 'month', start, end }),
    loadDebts(user),
  ])
  const names = new Map(categories.map(c => [c.id, c.name]))
  const closed = debts.filter(d => d.closed_at?.slice(0, 7) === wanted)
  const paidOff = closed.length ? paidOffIn(wanted, closed, await loadDebtEntries(user, closed.map(d => d.id)), today) : []
  const recap = monthRecap(
    wanted,
    entries as unknown as RecapEntry[],
    budget && budget.total > 0
      ? { total: budget.total, allocations: budget.lines.map(l => ({ category_id: l.category_id, amount: l.amount, name: names.get(l.category_id) ?? '' })) }
      : null,
    paidOff,
  )
  return {
    currency: currencyOf(user),
    month: recap.month,
    unfinished: wanted >= today.slice(0, 7),
    totals: recap.totals,
    entries: recap.entries,
    days_logged: recap.daysLogged,
    saved_percent_of_income: recap.savedShare === null ? null : Math.round(recap.savedShare * 100),
    top_spending: recap.top.map(t => ({ category: t.name, amount: t.amount, share_percent: Math.round(t.share * 100) })),
    biggest_expense: recap.biggest,
    budget: recap.budget,
    debts_paid_off: recap.paidOff,
  }
}
