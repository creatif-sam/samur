// Debts: what you owe and what's owed to you. A debt's payments are ordinary money
// entries with debt_id set, so the balance is always worked out from them:
//   you owe it  → your payments are expenses; money you borrowed came in as income
//   owed to you → money paid back to you is income; what you lent went out as an expense
// None of these count as spending or income (see isDebtEntry in summary.ts).

export type DebtDirection = 'owe' | 'owed'

export interface Debt {
  id: string
  direction: DebtDirection
  name: string
  person: string
  total: number
  due_date: string | null          // 'YYYY-MM-DD': when it, or the next payment, is due
  monthly_payment: number | null   // the usual payment; due every month when set
  note: string
  closed_at: string | null
  created_at: string
}

export interface DebtEntryLike {
  amount: number | string
  type: 'income' | 'expense'
  entry_date: string
  debt_id?: string | null
}

export interface DebtStatus {
  paid: number
  balance: number
  progress: number                 // 0 to 1
  paidOff: boolean
  payments: number
  lastPayment: string | null
  pace: number | null              // per month: the usual payment, or the last 3 months' average
  payoffMonth: string | null       // 'YYYY-MM' at that pace
  nextDue: string | null
  daysToDue: number | null         // negative when overdue
  paidThisCycle: boolean           // a payment since the last due date (monthly debts)
}

const round = (n: number) => Math.round(n * 100) / 100

// What a repayment is: money out when you owe it, money in when it's owed to you
export const paymentType = (d: Pick<Debt, 'direction'>): 'income' | 'expense' => (d.direction === 'owe' ? 'expense' : 'income')
// The money that started it: borrowed (came in) or lent (went out)
export const startType = (d: Pick<Debt, 'direction'>): 'income' | 'expense' => (d.direction === 'owe' ? 'income' : 'expense')

// Plain calendar maths on 'YYYY-MM-DD' strings, so time zones never shift a day
const toUtc = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const addDays = (key: string, days: number) => keyOf(toUtc(key) + days * 86_400_000)

// Same day of the month, n months on; the 31st becomes the month's last day
export function addMonths(key: string, n: number) {
  const [y, m, d] = key.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return keyOf(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last)))
}

// A monthly debt's due date moves on to the next month once it's passed; a one-off
// date stays put (and shows as overdue)
export function nextDue(debt: Pick<Debt, 'due_date' | 'monthly_payment'>, today: string) {
  if (!debt.due_date) return null
  if (!(Number(debt.monthly_payment) > 0) || debt.due_date >= today) return debt.due_date
  let n = 1
  while (addMonths(debt.due_date, n) < today && n < 1200) n++
  return addMonths(debt.due_date, n)
}

export function debtStatus(debt: Debt, entries: DebtEntryLike[], today: string): DebtStatus {
  const kind = paymentType(debt)
  const mine = entries.filter(e => e.debt_id === debt.id && e.type === kind)
  const paid = round(mine.reduce((s, e) => s + (Number(e.amount) || 0), 0))
  const total = Number(debt.total) || 0
  const balance = Math.max(0, round(total - paid))
  const paidOff = total > 0 && balance <= 0
  const lastPayment = mine.reduce<string | null>((last, e) => (!last || e.entry_date > last ? e.entry_date : last), null)

  // The pace: the usual payment if there is one, otherwise what was paid in the last 90 days, per month
  const since = addDays(today, -90)
  const recent = mine.filter(e => e.entry_date > since && e.entry_date <= today).reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const pace = Number(debt.monthly_payment) > 0 ? Number(debt.monthly_payment) : recent > 0 ? round(recent / 3) : null
  const payoffMonth = !paidOff && pace ? addMonths(`${today.slice(0, 7)}-01`, Math.ceil(balance / pace)).slice(0, 7) : null

  const due = paidOff || debt.closed_at ? null : nextDue(debt, today)
  const monthly = Number(debt.monthly_payment) > 0
  const cycleStart = due && monthly ? addMonths(due, -1) : null
  return {
    paid,
    balance,
    progress: total > 0 ? Math.min(1, paid / total) : 0,
    paidOff,
    payments: mine.length,
    lastPayment,
    pace,
    payoffMonth,
    nextDue: due,
    daysToDue: due ? daysBetween(today, due) : null,
    paidThisCycle: !!cycleStart && mine.some(e => e.entry_date > cycleStart && e.entry_date <= today),
  }
}

// What's still owed each way, over the debts that are open
export function debtOverview(debts: Debt[], entries: DebtEntryLike[], today: string) {
  let owe = 0, owed = 0
  for (const d of debts) {
    if (d.closed_at) continue
    const { balance } = debtStatus(d, entries, today)
    if (d.direction === 'owe') owe += balance
    else owed += balance
  }
  return { owe: round(owe), owed: round(owed) }
}

// The debts finished (closed with nothing left) within a month, for the recap
export function paidOffIn(month: string, debts: Debt[], entries: DebtEntryLike[], today: string) {
  return debts
    .filter(d => d.closed_at && d.closed_at.slice(0, 7) === month && debtStatus(d, entries, today).paidOff)
    .map(d => d.name)
}

// Should a reminder go out today? 3 days before the due date and on the day, unless
// it's paid off, closed, or (for a monthly debt) already paid since the last due date
export function reminderFor(debt: Debt, entries: DebtEntryLike[], today: string): { due: string; days: number } | null {
  if (debt.closed_at) return null
  const s = debtStatus(debt, entries, today)
  if (s.paidOff || !s.nextDue || s.daysToDue === null || s.paidThisCycle) return null
  return s.daysToDue === 3 || s.daysToDue === 0 ? { due: s.nextDue, days: s.daysToDue } : null
}
