'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarClock, ChevronDown, HandCoins, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslation } from '@/contexts/TranslationContext'
import { useMoneyFormat } from '@/lib/money/useMoneyFormat'
import { toLocalDateKey, parseDateKey } from '@/lib/money/dates'
import { appLocale } from '@/lib/i18n'
import {
  debtOverview, debtStatus, paymentType, startType,
  type Debt, type DebtDirection, type DebtStatus,
} from '@/lib/money/debts'

// What you owe and what's owed to you. A payment is a money entry tied to the debt,
// so it shows in the Log (not counted as spending) and the balance follows it.

type DebtEntry = { id: string; title: string; amount: number; type: 'income' | 'expense'; entry_date: string; debt_id: string }

const today = () => toLocalDateKey(new Date())
const dayLabel = (key: string, withYear = false) =>
  parseDateKey(key).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })
const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(appLocale(), { month: 'short', year: 'numeric' })
}

export default function MoneyDebts({ adding, setAdding }: { adding: boolean; setAdding: (v: boolean) => void }) {
  const supabase = useMemo(() => createClient(), [])
  const { tr } = useTranslation()
  const { format } = useMoneyFormat()
  const [debts, setDebts] = useState<Debt[] | null>(null)
  const [entries, setEntries] = useState<DebtEntry[]>([])
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<Debt | null>(null)
  const [paying, setPaying] = useState<Debt | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const now = today()

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const [d, e] = await Promise.all([
      supabase.from('debts').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
      supabase.from('money_entries').select('id, title, amount, type, entry_date, debt_id').eq('user_id', user.id).not('debt_id', 'is', null)
        .order('entry_date', { ascending: false }),
    ])
    if (d.error || e.error) { setFailed(true); setDebts([]); return }
    setFailed(false)
    setDebts((d.data ?? []).map(r => ({ ...r, total: Number(r.total), monthly_payment: r.monthly_payment === null ? null : Number(r.monthly_payment) })) as Debt[])
    setEntries((e.data ?? []).map(r => ({ ...r, amount: Number(r.amount) })) as DebtEntry[])
  }, [supabase])

  useEffect(() => { void load() }, [load])

  const statuses = useMemo(() => new Map((debts ?? []).map(d => [d.id, debtStatus(d, entries, now)])), [debts, entries, now])
  const overview = useMemo(() => debtOverview(debts ?? [], entries, now), [debts, entries, now])
  const open = (debts ?? []).filter(d => !d.closed_at)
  const owe = open.filter(d => d.direction === 'owe')
  const owed = open.filter(d => d.direction === 'owed')
  const closed = (debts ?? []).filter(d => d.closed_at)

  if (debts === null) return <div className="py-20 text-center text-sm text-muted-foreground">{tr('Loading…')}</div>
  if (failed) {
    return (
      <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        {tr('Debts could not be loaded. Try again in a moment.')}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* What's left each way */}
      {debts.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border bg-card p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{tr('You owe')}</p>
            <p className="mt-0.5 truncate text-lg font-black tabular-nums text-rose-600 dark:text-rose-400">{format(overview.owe)}</p>
          </div>
          <div className="rounded-2xl border bg-card p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{tr('Owed to you')}</p>
            <p className="mt-0.5 truncate text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-400">{format(overview.owed)}</p>
          </div>
        </div>
      )}

      {debts.length === 0 && (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-3 grid h-16 w-16 place-items-center rounded-full bg-indigo-50 text-3xl dark:bg-indigo-950/40">🤝</div>
          <p className="text-sm font-bold">{tr('No debts yet')}</p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            {tr('Keep track of a loan, a card, or money you lent a friend. Payments show in your Log but are not counted as spending.')}
          </p>
          <Button onClick={() => setAdding(true)} className="mt-4 rounded-xl bg-violet-600 text-white">
            <Plus className="h-4 w-4" /> {tr('Add a debt')}
          </Button>
        </div>
      )}

      <Section title={tr('You owe')} debts={owe} statuses={statuses} format={format} onEdit={setEditing} onPay={setPaying} />
      <Section title={tr('Owed to you')} debts={owed} statuses={statuses} format={format} onEdit={setEditing} onPay={setPaying} />

      {closed.length > 0 && (
        <div>
          <button onClick={() => setShowClosed(v => !v)} aria-expanded={showClosed} className="flex w-full items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('Paid off & closed ({n})', { n: closed.length })}
            <ChevronDown className={`h-4 w-4 transition ${showClosed ? 'rotate-180' : ''}`} />
          </button>
          {showClosed && (
            <div className="mt-2 space-y-2">
              {closed.map(d => (
                <DebtCard key={d.id} debt={d} status={statuses.get(d.id)!} format={format} onEdit={() => setEditing(d)} />
              ))}
            </div>
          )}
        </div>
      )}

      {(adding || editing) && (
        <DebtSheet
          debt={editing}
          status={editing ? statuses.get(editing.id) ?? null : null}
          payments={editing ? entries.filter(e => e.debt_id === editing.id) : []}
          format={format}
          onClose={() => { setAdding(false); setEditing(null) }}
          onSaved={load}
        />
      )}
      {paying && (
        <PaymentSheet debt={paying} status={statuses.get(paying.id)!} format={format} onClose={() => setPaying(null)} onSaved={load} />
      )}
    </div>
  )
}

function Section({ title, debts, statuses, format, onEdit, onPay }: {
  title: string
  debts: Debt[]
  statuses: Map<string, DebtStatus>
  format: (n: number) => string
  onEdit: (d: Debt) => void
  onPay: (d: Debt) => void
}) {
  if (debts.length === 0) return null
  return (
    <div>
      <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</h3>
      <div className="space-y-2">
        {debts.map(d => <DebtCard key={d.id} debt={d} status={statuses.get(d.id)!} format={format} onEdit={() => onEdit(d)} onPay={() => onPay(d)} />)}
      </div>
    </div>
  )
}

function DebtCard({ debt, status, format, onEdit, onPay }: {
  debt: Debt
  status: DebtStatus
  format: (n: number) => string
  onEdit: () => void
  onPay?: () => void
}) {
  const { tr } = useTranslation()
  const owe = debt.direction === 'owe'
  const bar = owe ? 'bg-rose-500' : 'bg-emerald-500'
  const due = status.daysToDue
  const dueChip = due === null ? null
    : due < 0 ? { text: tr('Overdue by {n} {n:day|days}', { n: -due }), tone: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' }
    : due === 0 ? { text: tr('Payment due today'), tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' }
    : due <= 7 ? { text: tr('Due in {n} {n:day|days}', { n: due }), tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' }
    : { text: tr('Due {date}', { date: dayLabel(status.nextDue!) }), tone: 'bg-muted text-muted-foreground' }

  return (
    <div className={`rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800/80 dark:bg-slate-900 ${debt.closed_at ? 'opacity-70' : ''}`}>
      <button onClick={onEdit} className="flex w-full items-start gap-3 text-left" aria-label={tr('Edit {title}', { title: debt.name })}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{debt.name}</p>
          {debt.person && <p className="truncate text-xs text-muted-foreground">{owe ? tr('To {name}', { name: debt.person }) : tr('From {name}', { name: debt.person })}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-black tabular-nums">{status.paidOff ? tr('Paid off') : format(status.balance)}</p>
          <p className="text-[11px] tabular-nums text-muted-foreground">{tr('of {amount}', { amount: format(debt.total) })}</p>
        </div>
        <Pencil className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>

      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={Math.round(status.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${status.paidOff ? 'bg-indigo-500' : bar}`} style={{ width: `${Math.round(status.progress * 100)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-semibold text-muted-foreground">
          {owe ? tr('{percent}% repaid', { percent: Math.round(status.progress * 100) }) : tr('{percent}% paid back', { percent: Math.round(status.progress * 100) })}
        </span>
        {dueChip && <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${dueChip.tone}`}><CalendarClock className="h-3 w-3" />{dueChip.text}</span>}
      </div>
      {status.payoffMonth && !debt.closed_at && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          {tr('Done by {month} at {amount}/month', { month: monthLabel(status.payoffMonth), amount: format(status.pace!) })}
        </p>
      )}

      {onPay && !status.paidOff && (
        <button onClick={onPay} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-50 py-2 text-xs font-bold text-violet-700 active:scale-[0.99] dark:bg-violet-950/40 dark:text-violet-300">
          <HandCoins className="h-3.5 w-3.5" /> {owe ? tr('Log a payment') : tr('Log money paid back')}
        </button>
      )}
    </div>
  )
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { tr } = useTranslation()
  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-black/40" onClick={onClose}>
      <div
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-label={title}
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1rem)' }}
        className="relative mx-auto max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-background p-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black">{title}</h2>
          <button onClick={onClose} aria-label={tr('Close')} className="text-muted-foreground"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  )
}

const money = (v: string) => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}

function DebtSheet({ debt, status, payments, format, onClose, onSaved }: {
  debt: Debt | null
  status: DebtStatus | null
  payments: DebtEntry[]
  format: (n: number) => string
  onClose: () => void
  onSaved: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const { tr } = useTranslation()
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? 'owe')
  const [name, setName] = useState(debt?.name ?? '')
  const [person, setPerson] = useState(debt?.person ?? '')
  const [total, setTotal] = useState(debt ? String(debt.total) : '')
  const [due, setDue] = useState(debt?.due_date ?? '')
  const [monthly, setMonthly] = useState(debt?.monthly_payment ? String(debt.monthly_payment) : '')
  const [note, setNote] = useState(debt?.note ?? '')
  const [logStart, setLogStart] = useState(false)
  const [startDate, setStartDate] = useState(today())
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function save() {
    if (saving) return
    const amount = money(total)
    const usual = monthly.trim() ? money(monthly) : null
    if (!name.trim()) { toast.error(tr('Give it a name')); return }
    if (!(amount > 0)) { toast.error(tr('Enter the total amount')); return }
    if (usual !== null && !(usual >= 0)) { toast.error(tr('Enter a valid usual payment')); return }
    setSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const fields = {
        direction, name: name.trim().slice(0, 120), person: person.trim().slice(0, 120), total: amount,
        due_date: due || null, monthly_payment: usual || null, note: note.trim().slice(0, 1000),
      }
      if (debt) {
        const { error } = await supabase.from('debts').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', debt.id)
        if (error) throw error
        toast.success(tr('Debt updated'))
      } else {
        const { data, error } = await supabase.from('debts').insert({ ...fields, user_id: user.id }).select('id').single()
        if (error) throw error
        // The money that started it: borrowed (came in) or lent (went out)
        if (logStart) {
          const { error: entryError } = await supabase.from('money_entries').insert({
            user_id: user.id, debt_id: data.id, amount, entry_date: startDate, category_id: null,
            type: startType({ direction }),
            title: direction === 'owe' ? tr('Borrowed · {name}', { name: fields.name }) : tr('Lent · {name}', { name: fields.name }),
          })
          if (entryError) toast.error(tr('The debt was saved, but the Log entry was not'), { description: entryError.message })
        }
        toast.success(tr('Debt added'))
      }
      onSaved()
      onClose()
    } catch (err) {
      toast.error(tr('Could not save'), { description: err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err) })
    } finally {
      setSaving(false)
    }
  }

  async function setClosed(close: boolean) {
    if (!debt) return
    const { error } = await supabase.from('debts').update({ closed_at: close ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', debt.id)
    if (error) { toast.error(tr('Could not save'), { description: error.message }); return }
    toast.success(close ? tr('Debt closed') : tr('Debt reopened'))
    onSaved()
    onClose()
  }

  async function remove() {
    if (!debt) return
    const { error } = await supabase.from('debts').delete().eq('id', debt.id)
    if (error) { toast.error(tr('Could not delete'), { description: error.message }); return }
    toast.success(tr('Debt deleted'))
    onSaved()
    onClose()
  }

  const owe = direction === 'owe'
  return (
    <Sheet title={debt ? tr('Edit debt') : tr('Add a debt')} onClose={onClose}>
      <div className="flex gap-1 rounded-xl bg-muted p-1">
        {(['owe', 'owed'] as const).map(d => (
          <button
            key={d}
            onClick={() => setDirection(d)}
            aria-pressed={direction === d}
            disabled={!!debt && payments.length > 0}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition disabled:opacity-60 ${direction === d ? 'bg-violet-600 text-white shadow' : 'text-muted-foreground'}`}
          >
            {d === 'owe' ? tr('I owe') : tr('Owed to me')}
          </button>
        ))}
      </div>

      <Field label={tr('Name')}>
        <Input value={name} onChange={e => setName(e.target.value)} maxLength={120} placeholder={owe ? tr('e.g. Car loan, credit card') : tr('e.g. Loan to Kofi')} className="text-[16px]" />
      </Field>
      <Field label={owe ? tr('Who you owe (optional)') : tr('Who owes you (optional)')}>
        <Input value={person} onChange={e => setPerson(e.target.value)} maxLength={120} className="text-[16px]" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tr('Total')}>
          <Input value={total} onChange={e => setTotal(e.target.value)} inputMode="decimal" placeholder="0" className="text-[16px]" />
        </Field>
        <Field label={tr('Usual payment')} hint={tr('Each month (optional)')}>
          <Input value={monthly} onChange={e => setMonthly(e.target.value)} inputMode="decimal" placeholder="0" className="text-[16px]" />
        </Field>
      </div>
      <Field label={tr('Due date (optional)')} hint={monthly.trim() ? tr('With a usual payment, it comes back each month.') : undefined}>
        <Input type="date" value={due} onChange={e => setDue(e.target.value)} className="text-[16px]" />
      </Field>
      <Field label={tr('Note (optional)')}>
        <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={1000} rows={2} className="w-full rounded-md border bg-transparent px-3 py-2 text-[16px] md:text-sm" />
      </Field>

      {!debt && (
        <div className="space-y-2 rounded-xl border p-3">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={logStart} onChange={e => setLogStart(e.target.checked)} className="mt-1 h-4 w-4 accent-violet-600" />
            <span>
              <span className="font-semibold">{owe ? tr('Add the money I borrowed to my Log') : tr('Add the money I lent to my Log')}</span>
              <span className="block text-[11px] text-muted-foreground">{tr('Not counted as income or spending.')}</span>
            </span>
          </label>
          {logStart && <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="text-[16px]" />}
        </div>
      )}

      <Button onClick={save} disabled={saving} className="w-full rounded-xl bg-violet-600 text-white">
        {saving ? tr('Saving…') : debt ? tr('Save') : tr('Add debt')}
      </Button>

      {debt && status && (
        <>
          {payments.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('In your Log')}</p>
              <ul className="divide-y rounded-xl border text-xs">
                {payments.slice(0, 6).map(p => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0 truncate">{dayLabel(p.entry_date, true)} · {p.title}</span>
                    <span className={`shrink-0 font-bold tabular-nums ${p.type === paymentType(debt) ? '' : 'text-muted-foreground'}`}>{format(p.amount)}</span>
                  </li>
                ))}
              </ul>
              {payments.length > 6 && <p className="mt-1 text-[11px] text-muted-foreground">{tr('{n} more in your Log', { n: payments.length - 6 })}</p>}
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setClosed(!debt.closed_at)} className="flex-1 rounded-xl">
              {debt.closed_at ? tr('Reopen') : status.paidOff ? tr('Mark as done') : tr('Close it')}
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(true)} className="flex-1 rounded-xl text-red-600">
              {tr('Delete')}
            </Button>
          </div>
          {!debt.closed_at && !status.paidOff && <p className="-mt-2 text-[11px] text-muted-foreground">{tr('Closing keeps it and its payments, out of the way.')}</p>}

          {confirmDelete && (
            <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950/40">
              <p className="font-semibold text-red-700 dark:text-red-300">
                {payments.length > 0
                  ? tr('Delete {name} and its {n} {n:entry|entries} from your Log?', { name: debt.name, n: payments.length })
                  : tr('Delete {name}?', { name: debt.name })}
              </p>
              {payments.length > 0 && <p className="text-xs text-red-700/80 dark:text-red-300/80">{tr('To keep the entries, close it instead.')}</p>}
              <div className="flex gap-2">
                <Button onClick={remove} className="flex-1 rounded-xl bg-red-600 text-white">{tr('Delete')}</Button>
                <Button variant="outline" onClick={() => setConfirmDelete(false)} className="flex-1 rounded-xl">{tr('Keep it')}</Button>
              </div>
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

function PaymentSheet({ debt, status, format, onClose, onSaved }: {
  debt: Debt
  status: DebtStatus
  format: (n: number) => string
  onClose: () => void
  onSaved: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const { tr } = useTranslation()
  const owe = debt.direction === 'owe'
  const suggested = Math.min(status.balance, Number(debt.monthly_payment) > 0 ? Number(debt.monthly_payment) : status.balance)
  const [amount, setAmount] = useState(String(suggested))
  const [date, setDate] = useState(today())
  const [saving, setSaving] = useState(false)

  async function save() {
    if (saving) return
    const value = money(amount)
    if (!(value > 0)) { toast.error(tr('Enter an amount')); return }
    if (value > status.balance + 0.001) { toast.error(tr("That's more than what's left ({amount})", { amount: format(status.balance) })); return }
    setSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { error } = await supabase.from('money_entries').insert({
        user_id: user.id, debt_id: debt.id, amount: value, entry_date: date, category_id: null,
        type: paymentType(debt),
        title: owe ? tr('Payment · {name}', { name: debt.name }) : tr('Paid back · {name}', { name: debt.name }),
      })
      if (error) throw error
      const left = Math.round((status.balance - value) * 100) / 100
      if (left <= 0) {
        await supabase.from('debts').update({ closed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', debt.id)
        toast.success(tr('🎉 {name} is paid off!', { name: debt.name }))
      } else {
        toast.success(tr('Payment logged'), { description: tr('{amount} left', { amount: format(left) }) })
      }
      onSaved()
      onClose()
    } catch (err) {
      toast.error(tr('Could not save'), { description: (err as { message?: string })?.message ?? String(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet title={owe ? tr('Payment towards {name}', { name: debt.name }) : tr('Money back for {name}', { name: debt.name })} onClose={onClose}>
      <p className="-mt-2 text-xs text-muted-foreground">{tr('{amount} left', { amount: format(status.balance) })}</p>
      <Field label={tr('Amount')}>
        <Input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" autoFocus className="text-[16px]" />
      </Field>
      {suggested < status.balance && (
        <button onClick={() => setAmount(String(status.balance))} className="-mt-2 rounded-full bg-muted px-3 py-1 text-xs font-semibold">
          {tr('All of it ({amount})', { amount: format(status.balance) })}
        </button>
      )}
      <Field label={tr('Date')}>
        <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="text-[16px]" />
      </Field>
      <p className="text-[11px] text-muted-foreground">{tr('It goes in your Log, not counted as spending or income.')}</p>
      <Button onClick={save} disabled={saving} className="w-full rounded-xl bg-violet-600 text-white">
        {saving ? tr('Saving…') : owe ? tr('Log payment') : tr('Log money back')}
      </Button>
    </Sheet>
  )
}
