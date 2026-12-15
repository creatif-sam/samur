'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { cn } from '@/lib/utils'
import { inPeriod, isOverdue, type GoalPeriod } from '@/lib/goals'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { groupRolesByCategory, roleProgress, type Role, type RoleCategory } from '@/lib/roles'
import { GoalLine, PeriodSwitch, RolePicker } from './GoalParts'

const PERIOD_LABEL: Record<GoalPeriod, string> = { weekly: 'This week', monthly: 'This month', quarterly: 'This quarter', yearly: 'This year' }

const STATUS = [
  { key: 'done', label: 'Done', color: 'bg-emerald-500' },
  { key: 'doing', label: 'In progress', color: 'bg-sky-500' },
  { key: 'blocked', label: 'Blocked', color: 'bg-orange-500' },
  { key: 'to_do', label: 'To do', color: 'bg-zinc-300 dark:bg-zinc-600' },
] as const

const SHORT_LIST = 3

type RoleGoal = Goal & { role_id?: string | null }

interface Props {
  goals: RoleGoal[]          // already narrowed to the chosen role
  roles: Role[]              // your active roles
  roleCategories: RoleCategory[]
  userId: string | null
  focusRole: string          // 'all', a role id, or 'unassigned'
  onFocusRole: (id: string) => void
  period: GoalPeriod
  onPeriod: (period: GoalPeriod) => void
  onUpdated: (goal: Goal) => void
  onAdd: () => void
}

// How your goals are going: the totals, what needs you now, and one period by date and by role.
// Each role's own progress is on the Roles tab.
export function GoalsOverview({ goals, roles, roleCategories, userId, focusRole, onFocusRole, period, onPeriod, onUpdated, onAdd }: Props) {
  const { tr } = useTranslation()
  const [showAll, setShowAll] = useState(false)
  const todayKey = toLocalDateKey(new Date())

  const orderedRoles = useMemo(() => groupRolesByCategory(roles, roleCategories).flatMap(g => g.roles), [roles, roleCategories])
  const roleById = useMemo(() => Object.fromEntries(roles.map(r => [r.id, r])) as Record<string, Role | undefined>, [roles])
  const roleOf = (g: RoleGoal) => (g.role_id ? roleById[g.role_id] : undefined)

  const total = goals.length
  const count = (status: Goal['status']) => goals.filter(g => g.status === status).length
  const progress = roleProgress(goals) ?? 0

  // Late first, then blocked, then due within seven days
  const attention = useMemo(() => {
    const soon = addDays(todayKey, 7)
    const rank = (g: Goal) => (isOverdue(g, todayKey) ? 0 : g.status === 'blocked' ? 1 : g.due_date && g.due_date.slice(0, 10) <= soon ? 2 : 3)
    return goals
      .filter(g => g.status !== 'done' && rank(g) < 3)
      .sort((a, b) => rank(a) - rank(b) || (a.due_date ?? '9').localeCompare(b.due_date ?? '9'))
  }, [goals, todayKey])
  const shownAttention = showAll ? attention : attention.slice(0, SHORT_LIST)

  const scoped = useMemo(() => goals.filter(g => g.due_date && inPeriod(parseDateKey(g.due_date.slice(0, 10)), period)), [goals, period])
  const scopedDone = scoped.filter(g => g.status === 'done').length

  // The period's goals under the role each one serves; goals with no role and shared ones come last
  const rows = [
    ...orderedRoles.map(r => ({ key: r.id, name: `${r.emoji ?? ''} ${tr(r.name)}`.trim(), color: r.color, goals: scoped.filter(g => g.role_id === r.id) })),
    { key: 'none', name: tr('No role'), color: '#94a3b8', goals: scoped.filter(g => !roleOf(g) && !(userId && g.owner_id !== userId)) },
    { key: 'shared', name: tr('Shared with you'), color: '#94a3b8', goals: scoped.filter(g => !roleOf(g) && !!userId && g.owner_id !== userId) },
  ].filter(r => r.goals.length)

  return (
    <div className="space-y-7">
      {roles.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <RolePicker roles={orderedRoles} value={focusRole} onChange={onFocusRole} />
          <p className="ml-auto shrink-0 text-[13px] text-muted-foreground">
            {tr('{r} {r:role|roles} · {c} {c:category|categories}', { r: roles.length, c: roleCategories.length })}
          </p>
        </div>
      )}

      {total === 0 ? (
        <div className="rounded-[20px] bg-muted/50 px-5 py-8 text-center">
          <p className="text-[15px] font-semibold">{tr('No goals yet')}</p>
          <button onClick={onAdd} className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full bg-violet-100 px-5 text-sm font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <Plus className="h-4 w-4" />{' '}{tr('Add a goal')}
          </button>
        </div>
      ) : (
        <>
          <section className="rounded-[20px] bg-muted/50 p-5">
            <div className="flex items-center gap-5">
              <ProgressRing pct={progress} label={tr('avg progress')} />
              <div className="min-w-0">
                <p className="text-3xl font-bold leading-tight tracking-tight">{count('done')}<span className="text-xl font-semibold text-muted-foreground"> / {total}</span></p>
                <p className="text-sm text-muted-foreground">{tr('goals completed')}</p>
              </div>
            </div>
            <div className="mt-5 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {STATUS.map(s => count(s.key) > 0 && <span key={s.key} className={s.color} style={{ width: `${(count(s.key) / total) * 100}%` }} />)}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 sm:gap-x-5">
              {STATUS.map(s => count(s.key) > 0 && (
                <li key={s.key} className="flex items-center gap-1 text-xs text-muted-foreground sm:text-[13px]">
                  <span className={cn('h-2 w-2 rounded-full', s.color)} />{tr(s.label)}<span className="font-semibold text-foreground">{count(s.key)}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2">
            <section className="min-w-0">
              <h3 className="text-[17px] font-bold tracking-tight">{tr('Needs attention')}</h3>
              {attention.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">{tr('Nothing overdue, blocked or due this week. You\'re on top of it.')}</p>
              ) : (
                <ul className="mt-1">
                  {shownAttention.map(g => <li key={g.id}><GoalLine goal={g} color={roleOf(g)?.color ?? '#7c3aed'} onUpdated={onUpdated} /></li>)}
                </ul>
              )}
              {attention.length > SHORT_LIST && (
                <button onClick={() => setShowAll(v => !v)} aria-expanded={showAll} className="h-11 text-sm font-semibold text-violet-700 dark:text-violet-300">
                  {showAll ? tr('Show less') : tr('See all {n}', { n: attention.length })}
                </button>
              )}
            </section>

            <section className="min-w-0">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-[17px] font-bold tracking-tight">{tr(PERIOD_LABEL[period])}</h3>
                {scoped.length > 0 && <p className="text-[13px] text-muted-foreground">{tr('{done} of {total} done', { done: scopedDone, total: scoped.length })}</p>}
              </div>
              <PeriodSwitch value={period} onChange={onPeriod} />
              {scoped.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{tr('No goals due {toLowerCase}.', { toLowerCase: tr(PERIOD_LABEL[period]).toLowerCase() })}</p>
              ) : (
                <>
                  <DueChart goals={scoped} period={period} todayKey={todayKey} />
                  {focusRole === 'all' && orderedRoles.length > 0 && (
                    <ul className="mt-6 space-y-3.5">
                      {rows.map(r => {
                        const done = r.goals.filter(g => g.status === 'done').length
                        return (
                          <li key={r.key}>
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="truncate text-sm">{r.name}</span>
                              <span className="shrink-0 text-[13px] text-muted-foreground">{tr('{done} of {total} done', { done, total: r.goals.length })}</span>
                            </div>
                            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full" style={{ width: `${(done / r.goals.length) * 100}%`, backgroundColor: r.color }} />
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function ProgressRing({ pct, label }: { pct: number; label: string }) {
  const r = 43
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0">
      <svg width={96} height={96} className="-rotate-90" aria-hidden>
        <circle cx={48} cy={48} r={r} fill="none" strokeWidth={8} className="stroke-foreground/10" />
        {pct > 0 && <circle cx={48} cy={48} r={r} fill="none" strokeWidth={8} strokeLinecap="round" className="stroke-violet-600 dark:stroke-violet-500" strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} />}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center leading-none">
        <p className="text-xl font-bold">{pct}%</p>
        <p className="mt-1 text-[10px] text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

// When the period's goals fall due: one bar per day, week or month, the finished part in green
function DueChart({ goals, period, todayKey }: { goals: Goal[]; period: GoalPeriod; todayKey: string }) {
  const { tr } = useTranslation()
  const bars = useMemo(() => {
    const now = parseDateKey(todayKey)
    const bucket = (label: string, match: (d: Date) => boolean, current: boolean) => {
      const due = goals.filter(g => match(parseDateKey(g.due_date!.slice(0, 10))))
      return { label, total: due.length, done: due.filter(g => g.status === 'done').length, current }
    }
    if (period === 'weekly') {
      return Array.from({ length: 7 }, (_, i) => {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + i)
        return bucket(day.toLocaleDateString(appLocale(), { weekday: 'narrow' }), d => d.getDate() === day.getDate(), day.getDate() === now.getDate())
      })
    }
    if (period === 'monthly') {
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const part = (d: Date) => Math.floor((d.getDate() - 1) / 7)
      return Array.from({ length: Math.ceil(days / 7) }, (_, i) => bucket(`${i * 7 + 1}–${Math.min(days, i * 7 + 7)}`, d => part(d) === i, part(now) === i))
    }
    const months = period === 'quarterly' ? [0, 1, 2].map(i => Math.floor(now.getMonth() / 3) * 3 + i) : Array.from({ length: 12 }, (_, i) => i)
    return months.map(m => bucket(new Date(now.getFullYear(), m, 1).toLocaleDateString(appLocale(), { month: period === 'yearly' ? 'narrow' : 'short' }), d => d.getMonth() === m, now.getMonth() === m))
  }, [goals, period, todayKey])
  const most = Math.max(...bars.map(b => b.total))

  return (
    <div className="mt-5">
      <ul className="flex gap-1.5">
        {bars.map((b, i) => {
          const open = b.total - b.done
          const text = `${b.label}: ${tr('{done} of {total} done', { done: b.done, total: b.total })}`
          return (
            <li key={i} title={text} aria-label={text} className="flex min-w-0 flex-1 flex-col items-center">
              <span className="flex h-28 w-full max-w-8 flex-col justify-end gap-0.5" aria-hidden>
                {b.total > 0 && <span className="text-center text-xs font-semibold">{b.total}</span>}
                {open > 0 && <span className="rounded-t bg-violet-500" style={{ height: `${(open / most) * 75}%` }} />}
                {b.done > 0 && <span className={cn('bg-emerald-500', open === 0 && 'rounded-t')} style={{ height: `${(b.done / most) * 75}%` }} />}
              </span>
              <span className="h-px w-full bg-border" aria-hidden />
              <span className={cn('mt-1.5 whitespace-nowrap text-[11px]', b.current ? 'font-bold' : 'text-muted-foreground')} aria-hidden>{b.label}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-2.5 flex justify-center gap-4 text-xs text-muted-foreground" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />{tr('Done')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />{tr('Open')}</span>
      </div>
    </div>
  )
}
