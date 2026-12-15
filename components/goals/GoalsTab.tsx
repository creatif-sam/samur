'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import confetti from 'canvas-confetti'
import { toast } from 'sonner'
import { Check, ChevronDown, Plus } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { createClient } from '@/lib/supabase/client'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GOAL_STATUSES, dueDate, inPeriod, isOverdue, sortGoals, type GoalPeriod } from '@/lib/goals'
import { changeGoalStatus } from '@/lib/goalStatus'
import { daysBetween, toLocalDateKey } from '@/lib/dates'
import { groupGoals, groupRolesByCategory, type Role, type RoleCategory } from '@/lib/roles'
import { cn } from '@/lib/utils'

const PERIODS: { value: GoalPeriod; label: string }[] = [
  { value: 'weekly', label: 'Week' }, { value: 'monthly', label: 'Month' }, { value: 'quarterly', label: 'Quarter' }, { value: 'yearly', label: 'Year' },
]

interface Props {
  goals: Goal[]            // already narrowed to the chosen role
  roles: Role[]            // your active roles
  roleCategories: RoleCategory[]
  userId: string
  focusRole: string        // 'all', a role id, or 'unassigned'
  onFocusRole: (id: string) => void
  period: GoalPeriod
  onPeriod: (period: GoalPeriod) => void
  onUpdated: (goal: Goal) => void
  onAdd: () => void
}

// The goals due in a period, under the role each one serves. The ring is the goal's progress
// and changes its status; everything else about a goal is on its own page.
export default function GoalsTab({ goals, roles, roleCategories, userId, focusRole, onFocusRole, period, onPeriod, onUpdated, onAdd }: Props) {
  const { tr } = useTranslation()
  const [showDone, setShowDone] = useState(false)

  const orderedRoles = useMemo(() => groupRolesByCategory(roles, roleCategories).flatMap(g => g.roles), [roles, roleCategories])
  const shown = useMemo(() => goals.filter(g => {
    // Goals with no date always show, and late ones stay until they are done
    const d = dueDate(g)
    return !d || isOverdue(g) || inPeriod(d, period)
  }), [goals, period])
  const sections = useMemo(() => {
    const groups = groupGoals(shown, userId, orderedRoles)
    return [
      ...orderedRoles.map(r => ({ key: r.id, title: `${r.emoji ?? ''} ${tr(r.name)}`.trim(), color: r.color, goals: groups.byRole[r.id] ?? [] })),
      { key: 'unassigned', title: orderedRoles.length ? tr('No role') : '', color: '#7c3aed', goals: Object.values(groups.unassigned).flat() },
      { key: 'shared', title: tr('Shared with you'), color: '#7c3aed', goals: groups.shared },
    ]
      .filter(s => s.goals.length)
      .map(s => ({ ...s, goals: sortGoals(s.goals) }))
  }, [shown, userId, orderedRoles, tr])

  const open = sections.map(s => ({ ...s, goals: s.goals.filter(g => g.status !== 'done') })).filter(s => s.goals.length)
  const done = sections.flatMap(s => s.goals.filter(g => g.status === 'done').map(goal => ({ goal, color: s.color })))
  const focused = orderedRoles.find(r => r.id === focusRole)

  async function setStatus(goal: Goal, status: Goal['status']) {
    if (status === goal.status) return
    const updated = await changeGoalStatus(createClient(), goal, status)
    if (!updated) { toast.error(tr('Couldn\'t update the goal')); return }
    onUpdated(updated)
    // The last open goal of a role deserves a little party
    const section = sections.find(s => s.goals.some(g => g.id === goal.id))
    if (status === 'done' && section?.goals.every(g => g.id === goal.id || g.status === 'done')) {
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 }, colors: [section.color, '#ffffff'] })
    }
  }

  const roleChoices = [
    { id: 'all', label: tr('All roles') },
    ...orderedRoles.map(r => ({ id: r.id, label: `${r.emoji ?? ''} ${tr(r.name)}`.trim() })),
    { id: 'unassigned', label: tr('No role') },
  ]

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex gap-1 rounded-full bg-muted/60 p-1">
          {PERIODS.map(p => (
            <button key={p.value} onClick={() => onPeriod(p.value)} aria-pressed={period === p.value}
              className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold transition', period === p.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {tr(p.label)}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          {orderedRoles.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label={tr('Choose a role')} className={cn('flex h-9 min-w-0 items-center gap-1 rounded-full pl-3.5 pr-2.5 text-[13px] font-semibold transition',
                  focusRole === 'all' ? 'bg-muted/60 hover:bg-muted' : 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300')}>
                  <span className="truncate">{focused ? `${focused.emoji ?? ''} ${tr(focused.name)}`.trim() : focusRole === 'unassigned' ? tr('No role') : tr('All roles')}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-[60dvh] overflow-y-auto">
                {roleChoices.map(c => (
                  <DropdownMenuItem key={c.id} onClick={() => onFocusRole(c.id)} className="gap-3">
                    <span className="flex-1">{c.label}</span>{focusRole === c.id && <Check className="h-4 w-4" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {shown.length > 0 && <p className="ml-auto shrink-0 text-[13px] text-muted-foreground">{tr('{n} {n:goal|goals}, {d} done', { n: shown.length, d: done.length })}</p>}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-[20px] bg-muted/50 px-5 py-8 text-center">
          <p className="text-[15px] font-semibold">{tr('No goals in this period')}</p>
          <button onClick={onAdd} className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full bg-violet-100 px-5 text-sm font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <Plus className="h-4 w-4" />{' '}{tr('Add a goal')}
          </button>
        </div>
      ) : open.length === 0 ? (
        <p className="rounded-[20px] bg-muted/50 px-5 py-8 text-center text-[15px] font-semibold">{tr('Everything here is done.')}</p>
      ) : (
        <div className={cn('grid gap-x-10 gap-y-6', open.length > 1 && 'lg:grid-cols-2')}>
          {open.map(s => (
            <section key={s.key} className="min-w-0">
              {focusRole === 'all' && s.title && <h3 className="mb-1 truncate text-[13px] font-semibold text-muted-foreground">{s.title}</h3>}
              <ul>{s.goals.map(g => <li key={g.id}><GoalLine goal={g} color={s.color} onStatus={setStatus} /></li>)}</ul>
            </section>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <section>
          <button onClick={() => setShowDone(d => !d)} aria-expanded={showDone} className="flex h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            {tr('Done goals')} · {done.length} <ChevronDown className={cn('h-4 w-4 transition-transform', showDone && 'rotate-180')} />
          </button>
          {showDone && <ul className="grid gap-x-10 lg:grid-cols-2">{done.map(d => <li key={d.goal.id} className="min-w-0"><GoalLine goal={d.goal} color={d.color} onStatus={setStatus} /></li>)}</ul>}
        </section>
      )}
    </div>
  )
}

function GoalLine({ goal, color, onStatus }: { goal: Goal; color: string; onStatus: (goal: Goal, status: Goal['status']) => Promise<void> }) {
  const { tr } = useTranslation()
  const [saving, setSaving] = useState(false)
  const done = goal.status === 'done'
  const late = isOverdue(goal)
  const due = dueText(goal, tr)
  const details = done ? [] : [goal.status === 'blocked' ? tr('Blocked') : null, goal.progress > 0 ? `${goal.progress}%` : null].filter(Boolean)

  return (
    <div className="-mx-2 flex items-center gap-1 rounded-2xl hover:bg-muted/50">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button disabled={saving} aria-label={tr('Status of {title}', { title: goal.title })} className={cn('grid h-12 w-11 shrink-0 place-items-center rounded-full', saving && 'animate-pulse')}>
            <StatusRing goal={goal} color={color} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {GOAL_STATUSES.map(s => (
            <DropdownMenuItem key={s.value} className="gap-6" onClick={async () => { setSaving(true); await onStatus(goal, s.value); setSaving(false) }}>
              <span className="flex-1">{tr(s.label)}</span>{goal.status === s.value && <Check className="h-4 w-4" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href={`/protected/goals/${goal.id}`} className="min-w-0 flex-1 py-2.5 pr-2">
        <span className={cn('line-clamp-2 text-[15px] leading-snug', done && 'text-muted-foreground line-through')}>{tr(goal.title)}</span>
        {!done && (due || details.length > 0) && (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {due && <span className={cn(late && 'font-semibold text-red-600 dark:text-red-400')}>{due}</span>}
            {due && details.length > 0 && ' · '}{details.join(' · ')}
          </span>
        )}
      </Link>
    </div>
  )
}

// The goal's progress as a ring in its role's colour; full and ticked once done
function StatusRing({ goal, color }: { goal: Goal; color: string }) {
  if (goal.status === 'done') return <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-500"><Check className="h-3.5 w-3.5 text-white" strokeWidth={3} /></span>
  const r = 10.5
  const c = 2 * Math.PI * r
  const blocked = goal.status === 'blocked'
  const progress = Math.max(0, Math.min(100, goal.progress ?? 0))
  return (
    <svg width={24} height={24} className="-rotate-90" aria-hidden>
      <circle cx={12} cy={12} r={r} fill="none" strokeWidth={3} className="stroke-foreground/15" />
      {progress > 0 && <circle cx={12} cy={12} r={r} fill="none" strokeWidth={3} strokeLinecap="round" stroke={blocked ? '#f97316' : color} strokeDasharray={c} strokeDashoffset={c - (c * progress) / 100} />}
      {blocked && <rect x={11} y={7.5} width={2} height={9} rx={1} fill="#f97316" />}
    </svg>
  )
}

function dueText(goal: Goal, tr: (text: string, vars?: Record<string, string | number>) => string) {
  const due = dueDate(goal)
  if (!due || !goal.due_date) return null
  const days = daysBetween(toLocalDateKey(new Date()), goal.due_date.slice(0, 10))
  if (days < 0) {
    const late = tr('{d} {d:day|days} late', { d: -days })
    return late.charAt(0).toUpperCase() + late.slice(1)
  }
  if (days === 0) return tr('Due today')
  if (days === 1) return tr('Due tomorrow')
  const sameYear = due.getFullYear() === new Date().getFullYear()
  return due.toLocaleDateString(appLocale(), { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}
