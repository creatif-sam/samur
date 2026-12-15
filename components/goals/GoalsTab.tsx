'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useMemo, useState } from 'react'
import confetti from 'canvas-confetti'
import { ChevronDown, Plus } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { dueDate, inPeriod, isOverdue, sortGoals, type GoalPeriod } from '@/lib/goals'
import { groupGoals, groupRolesByCategory, type Role, type RoleCategory } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { GoalLine, PeriodSwitch, RolePicker } from './GoalParts'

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

  function updated(goal: Goal) {
    onUpdated(goal)
    // The last open goal of a role deserves a little party
    const section = open.find(s => s.goals.some(g => g.id === goal.id))
    if (goal.status === 'done' && section?.goals.length === 1) {
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 }, colors: [section.color, '#ffffff'] })
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PeriodSwitch value={period} onChange={onPeriod} />
        <div className="flex items-center justify-between gap-3">
          {orderedRoles.length > 0 && <RolePicker roles={orderedRoles} value={focusRole} onChange={onFocusRole} />}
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
              <ul>{s.goals.map(g => <li key={g.id}><GoalLine goal={g} color={s.color} onUpdated={updated} /></li>)}</ul>
            </section>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <section>
          <button onClick={() => setShowDone(d => !d)} aria-expanded={showDone} className="flex h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            {tr('Done goals')} · {done.length} <ChevronDown className={cn('h-4 w-4 transition-transform', showDone && 'rotate-180')} />
          </button>
          {showDone && <ul className="grid gap-x-10 lg:grid-cols-2">{done.map(d => <li key={d.goal.id} className="min-w-0"><GoalLine goal={d.goal} color={d.color} onUpdated={updated} /></li>)}</ul>}
        </section>
      )}
    </div>
  )
}
