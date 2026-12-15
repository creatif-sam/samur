'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Check, ChevronDown } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { createClient } from '@/lib/supabase/client'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GOAL_STATUSES, dueDate, isOverdue, type GoalPeriod } from '@/lib/goals'
import { changeGoalStatus } from '@/lib/goalStatus'
import { daysBetween, toLocalDateKey } from '@/lib/dates'
import type { Role } from '@/lib/roles'
import { cn } from '@/lib/utils'

// What the Overview and the Goals tab share: the period, the role, and one goal on one line

const PERIODS: { value: GoalPeriod; label: string }[] = [
  { value: 'weekly', label: 'Week' }, { value: 'monthly', label: 'Month' }, { value: 'quarterly', label: 'Quarter' }, { value: 'yearly', label: 'Year' },
]

export function PeriodSwitch({ value, onChange }: { value: GoalPeriod; onChange: (period: GoalPeriod) => void }) {
  const { tr } = useTranslation()
  return (
    <div className="flex gap-1 rounded-full bg-muted/60 p-1">
      {PERIODS.map(p => (
        <button key={p.value} onClick={() => onChange(p.value)} aria-pressed={value === p.value}
          className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold transition', value === p.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          {tr(p.label)}
        </button>
      ))}
    </div>
  )
}

// value: 'all', a role id, or 'unassigned'
export function RolePicker({ roles, value, onChange }: { roles: Role[]; value: string; onChange: (id: string) => void }) {
  const { tr } = useTranslation()
  const choices = [
    { id: 'all', label: tr('All roles') },
    ...roles.map(r => ({ id: r.id, label: `${r.emoji ?? ''} ${tr(r.name)}`.trim() })),
    { id: 'unassigned', label: tr('No role') },
  ]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label={tr('Choose a role')} className={cn('flex h-9 min-w-0 items-center gap-1 rounded-full pl-3.5 pr-2.5 text-[13px] font-semibold transition',
          value === 'all' ? 'bg-muted/60 hover:bg-muted' : 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300')}>
          <span className="truncate">{(choices.find(c => c.id === value) ?? choices[0]).label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[60dvh] overflow-y-auto">
        {choices.map(c => (
          <DropdownMenuItem key={c.id} onClick={() => onChange(c.id)} className="gap-3">
            <span className="flex-1">{c.label}</span>{value === c.id && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// The ring is the goal's progress and changes its status; the rest of the line opens the goal
export function GoalLine({ goal, color, onUpdated }: { goal: Goal; color: string; onUpdated: (goal: Goal) => void }) {
  const { tr } = useTranslation()
  const [saving, setSaving] = useState(false)
  const done = goal.status === 'done'
  const late = isOverdue(goal)
  const due = dueText(goal, tr)
  const details = done ? [] : [goal.status === 'blocked' ? tr('Blocked') : null, goal.progress > 0 ? `${goal.progress}%` : null].filter(Boolean)

  async function setStatus(status: Goal['status']) {
    if (status === goal.status) return
    setSaving(true)
    const updated = await changeGoalStatus(createClient(), goal, status)
    setSaving(false)
    if (updated) onUpdated(updated)
    else toast.error(tr('Couldn\'t update the goal'))
  }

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
            <DropdownMenuItem key={s.value} className="gap-6" onClick={() => void setStatus(s.value)}>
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
