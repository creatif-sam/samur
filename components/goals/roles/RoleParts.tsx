'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import type { Goal } from '@/lib/types'
import { isOverdue } from '@/lib/goals'
import { parseDateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'

export type RoleGoal = Goal & { role_id?: string | null }

// The role's icon inside a ring that fills with the progress of its goals
export function RoleRing({ emoji, color, progress }: { emoji: string | null; color: string; progress: number | null }) {
  const size = 60
  const stroke = 4
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-foreground/10" />
        {!!progress && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke={color}
            strokeDasharray={c} strokeDashoffset={c - (c * progress) / 100} />
        )}
      </svg>
      <span className="text-2xl leading-none">{emoji ?? '🎯'}</span>
    </span>
  )
}

export function Statement({ label, text }: { label: string; text: string }) {
  const [full, setFull] = useState(false)
  return (
    <button type="button" onClick={() => setFull(f => !f)} aria-expanded={full} className="block w-full text-left">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className={cn('mt-0.5 whitespace-pre-line text-[15px] leading-relaxed', full ? 'block' : 'line-clamp-3')}>{text}</span>
    </button>
  )
}

const STATUS_RING: Record<Goal['status'], string> = {
  done: 'border-emerald-500 bg-emerald-500', doing: 'border-sky-500', blocked: 'border-orange-500', to_do: 'border-muted-foreground/40',
}

export function GoalRow({ goal }: { goal: Goal }) {
  const { tr } = useTranslation()
  const done = goal.status === 'done'
  const due = goal.due_date ? parseDateKey(goal.due_date).toLocaleDateString(appLocale(), { month: 'short', day: 'numeric' }) : null
  return (
    <Link href={`/protected/goals/${goal.id}`} className="-mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted/60">
      <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', STATUS_RING[goal.status])}>
        {done && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
      </span>
      <span className={cn('min-w-0 flex-1 truncate text-[15px]', done && 'text-muted-foreground line-through')}>{tr(goal.title)}</span>
      {due && <span className={cn('shrink-0 text-xs', isOverdue(goal) ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted-foreground')}>{due}</span>}
    </Link>
  )
}
