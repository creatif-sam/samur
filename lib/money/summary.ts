// How money entries add up. Moving money into savings isn't spending: an expense in a
// savings category counts as "saved", and income from a savings category (taking money
// back out) lowers what was saved instead of counting as earnings.
// Debts work the same way: an entry tied to a debt (a repayment, money lent or
// borrowed, money paid back to you) is neither spending nor income; it counts
// under "debts" instead.

export type MoneyType = 'income' | 'expense'
export interface EntryLike {
  amount: number
  type: MoneyType
  entry_date: string
  debt_id?: string | null
  money_categories?: { name?: string | null } | { name?: string | null }[] | null
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// "Savings", "Saving", "Épargne", "Investments", "Emergency fund"…
export function isSavingsCategory(name: string | null | undefined) {
  return !!name && /\b(sav(e|ing|ings)|epargne|invest|emergency fund|fonds d'urgence)/.test(fold(name))
}

export const categoryName = (e: EntryLike) => {
  const c = Array.isArray(e.money_categories) ? e.money_categories[0] : e.money_categories
  return c?.name ?? null
}
export const isSavingsEntry = (e: EntryLike) => isSavingsCategory(categoryName(e))
export const isDebtEntry = (e: Pick<EntryLike, 'debt_id'>) => !!e.debt_id

// Real spending: an expense that isn't a move to savings or money towards a debt.
// Every total, chart and budget uses this one rule.
export const isSpending = (e: EntryLike) => e.type === 'expense' && !isDebtEntry(e) && !isSavingsEntry(e)

export interface Totals {
  income: number  // money earned (not counting money taken out of savings)
  spent: number   // money spent (not counting money put into savings)
  saved: number   // put into savings, minus what was taken back out
  debts: number   // towards debts (repaid or lent), minus what came back
  left: number    // income - spent - saved - debts
}

export function summarize(entries: EntryLike[]): Totals {
  let income = 0, spent = 0, saved = 0, debts = 0
  for (const e of entries) {
    const amount = Number(e.amount) || 0
    if (isDebtEntry(e)) debts += e.type === 'expense' ? amount : -amount
    else if (isSavingsEntry(e)) saved += e.type === 'expense' ? amount : -amount
    else if (e.type === 'income') income += amount
    else spent += amount
  }
  const round = (n: number) => Math.round(n * 100) / 100
  return { income: round(income), spent: round(spent), saved: round(saved), debts: round(debts), left: round(income - spent - saved - debts) }
}

// Spending only (savings and debts left out), e.g. for a day's heading, the charts and the budget
export const spentOf = (entries: EntryLike[]) => summarize(entries).spent

// This period against the one before: how much more or less was spent
export function compareSpending(now: number, before: number): { diff: number; direction: 'less' | 'more' | 'same' } {
  const diff = Math.round((now - before) * 100) / 100
  return { diff: Math.abs(diff), direction: diff < 0 ? 'less' : diff > 0 ? 'more' : 'same' }
}

// ── Which categories fit an entry type ──
// Categories don't say whether they're for income or expenses, so it comes from how
// they've been used: one only ever used for income isn't offered for an expense (and the
// reverse). New or mixed categories and savings fit both.
export type CategoryUsage = Record<string, { income: number; expense: number }>

export function categoryUsage(rows: { category_id: string | null; type: MoneyType }[]): CategoryUsage {
  const out: CategoryUsage = {}
  for (const r of rows) {
    if (!r.category_id) continue
    const u = (out[r.category_id] ??= { income: 0, expense: 0 })
    u[r.type]++
  }
  return out
}

export function fitsType(cat: { id: string; name: string }, type: MoneyType, usage: CategoryUsage) {
  if (isSavingsCategory(cat.name)) return true
  const u = usage[cat.id]
  if (!u) return true
  const other = type === 'income' ? u.expense : u.income
  const same = type === 'income' ? u.income : u.expense
  return same > 0 || other === 0
}
