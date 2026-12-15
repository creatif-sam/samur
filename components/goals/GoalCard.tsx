'use client'

import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { Goal } from '@/lib/types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { createClient } from '@/lib/supabase/client'
import {
  Calendar,
  MoreVertical,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  Plus,
  CheckCircle2,
  Circle,
  CalendarPlus,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import ScheduleGoalDialog from './ScheduleGoalDialog'
import { dueDate, isOverdue as goalIsOverdue, statusForProgress } from '@/lib/goals'
import { changeGoalStatus, saveGoalProgress } from '@/lib/goalStatus'

const PROGRESS_STEPS = [0, 25, 50, 75, 100]

type EnhancedGoal = Goal & {
  visions?: { title: string; color: string; emoji: string } | null
  goal_categories?: { name: string; color: string; emoji: string } | null
}

export type { EnhancedGoal }

export function GoalCard({
  goal,
  canManage,
  onUpdated,
  onEditInitiated,
  onDeleteInitiated,
  defaultExpanded = false,
  linkTitle = true,
}: {
  goal: EnhancedGoal,
  canManage: boolean,
  onUpdated: (goal: Goal) => void, 
  onEditInitiated: () => void,
  onDeleteInitiated: () => void,
  defaultExpanded?: boolean,
  linkTitle?: boolean,
}) {
  const { tr } = useTranslation()
  const supabase = createClient()
  const [showMilestones, setShowMilestones] = useState(false)
  const [milestones, setMilestones] = useState<{ id: string; title: string; is_done: boolean; position: number }[]>([])
  const [milestonesLoaded, setMilestonesLoaded] = useState(false)
  const [newMilestone, setNewMilestone] = useState('')
  const [addingMilestone, setAddingMilestone] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const due = dueDate(goal)
  const formattedDate = due ? due.toLocaleDateString(appLocale() ?? 'en-US', { month: 'short', day: 'numeric' }) : null
  const isOverdue = goalIsOverdue(goal)

  const loadMilestones = async () => {
    const { data } = await supabase
      .from('goal_milestones')
      .select('*')
      .eq('goal_id', goal.id)
      .order('position')
    setMilestones(data ?? [])
    setMilestonesLoaded(true)
  }

  const toggleMilestones = async () => {
    if (!milestonesLoaded) await loadMilestones()
    setShowMilestones(v => !v)
  }

  // The goal page opens with milestones and progress visible
  useEffect(() => {
    if (!defaultExpanded) return
    loadMilestones().then(() => setShowMilestones(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultExpanded, goal.id])

  const addMilestone = async () => {
    const title = newMilestone.trim()
    if (!title) return
    const pos = milestones.length
    const { data } = await supabase
      .from('goal_milestones')
      .insert({ goal_id: goal.id, title, position: pos })
      .select()
      .single()
    if (data) {
      const updated = [...milestones, data]
      setMilestones(updated)
      setNewMilestone('')
      setAddingMilestone(false)
      syncProgressFromMilestones(updated)
    }
  }

  const toggleMilestoneDone = async (id: string, current: boolean) => {
    await supabase.from('goal_milestones').update({ is_done: !current }).eq('id', id)
    const updated = milestones.map(m => m.id === id ? { ...m, is_done: !current } : m)
    setMilestones(updated)
    syncProgressFromMilestones(updated)
  }

  const deleteMilestone = async (id: string) => {
    await supabase.from('goal_milestones').delete().eq('id', id)
    const updated = milestones.filter(m => m.id !== id)
    setMilestones(updated)
    syncProgressFromMilestones(updated)
  }

  const syncProgressFromMilestones = async (list: typeof milestones) => {
    if (!list.length) return
    const pct = Math.round((list.filter(m => m.is_done).length / list.length) * 100)
    await saveProgress(pct, statusForProgress(pct, goal.status))
  }

  async function saved(update: Promise<Goal | null>) {
    const updated = await update
    if (updated) onUpdated(updated)
    else toast.error(tr('Couldn\'t update the goal'))
  }
  const saveProgress = (progress: number, status: Goal['status']) => saved(saveGoalProgress(supabase, goal, progress, status))

  // Manual progress for goals without milestones
  const setManualProgress = (progress: number) => saveProgress(progress, statusForProgress(progress, goal.status))

  const updateStatus = (status: Goal['status']) => saved(changeGoalStatus(supabase, goal, status))

  const doneCount = milestones.filter(m => m.is_done).length

  return (
    <div className={cn(
      'rounded-[20px] bg-card dark:bg-zinc-900/50 border border-border/50 shadow-sm overflow-hidden transition-all',
      goal.status === 'done' && 'opacity-60'
    )}>
      {/* Main row */}
      <div className="p-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
              {goal.goal_categories && (
                <span
                  className="text-[8px] font-black px-2 py-0.5 rounded-md text-white uppercase"
                  style={{ backgroundColor: goal.goal_categories.color }}
                >
                  {goal.goal_categories.emoji} {tr(goal.goal_categories.name)}
                </span>
              )}
              {formattedDate && (
                <span className={cn(
                  'text-[9px] font-bold uppercase flex items-center gap-1',
                  isOverdue ? 'text-red-500 font-black' : 'text-muted-foreground'
                )}>
                  <Calendar className="w-2.5 h-2.5" />
                  {isOverdue ? '⚠ ' : ''}{formattedDate}
                </span>
              )}
            </div>

            {linkTitle ? (
              <Link
                href={`/protected/goals/${goal.id}`}
                className={cn(
                  "text-[13px] leading-tight font-bold hover:underline",
                  goal.status === 'done' ? "text-muted-foreground/60 line-through" : "text-foreground"
                )}
              >
                {tr(goal.title)}
              </Link>
            ) : (
              <span className={cn(
                "text-[13px] leading-tight font-bold",
                goal.status === 'done' ? "text-muted-foreground/60 line-through" : "text-foreground"
              )}>
                {tr(goal.title)}
              </span>
            )}

            {(goal.progress ?? 0) > 0 && goal.status !== 'done' && (
              <div className="flex items-center gap-2">
                <div className="h-1 flex-1 max-w-[140px] rounded-full bg-secondary overflow-hidden">
                  <div className="h-full rounded-full bg-violet-500" style={{ width: `${goal.progress}%` }} />
                </div>
                <span className="text-[9px] font-bold text-muted-foreground">{goal.progress}%</span>
              </div>
            )}

            {/* Milestones toggle */}
            <button
              onClick={toggleMilestones}
              className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground transition-colors w-fit"
            >
              {showMilestones ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              {milestonesLoaded && milestones.length > 0 ? tr('{doneCount}/{milestonesCount} milestones', { doneCount: doneCount, milestonesCount: milestones.length }) : tr('Milestones & progress')}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Select value={goal.status} onValueChange={(v) => updateStatus(v as Goal['status'])}>
              <SelectTrigger className={cn(
                "w-[80px] h-8 text-[10px] font-black border-none shrink-0",
                goal.status === 'done'    && 'bg-green-500/10 text-green-600',
                goal.status === 'doing'  && 'bg-blue-500/10 text-blue-600',
                goal.status === 'blocked'&& 'bg-orange-500/10 text-orange-600',
                goal.status === 'to_do'  && 'bg-secondary'
              )}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="to_do">{tr('TO DO')}</SelectItem>
                <SelectItem value="doing">{tr('DOING')}</SelectItem>
                <SelectItem value="blocked">{tr('BLOCKED')}</SelectItem>
                <SelectItem value="done">{tr('DONE')}</SelectItem>
              </SelectContent>
            </Select>

            {goal.status !== 'done' && (
              <button
                onClick={() => setScheduling(true)}
                aria-label={tr('Schedule time in planner')}
                className="p-1.5 hover:bg-secondary rounded-full transition-colors"
              >
                <CalendarPlus className="w-4 h-4 text-muted-foreground" />
              </button>
            )}

            {canManage && <DropdownMenu>
              <DropdownMenuTrigger className="p-1.5 hover:bg-secondary rounded-full outline-none transition-colors">
                <MoreVertical className="w-4 h-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                <DropdownMenuItem onClick={onEditInitiated} className="gap-2 text-xs font-medium cursor-pointer">
                  <Pencil className="w-3.5 h-3.5" />{' '}{tr('Edit Goal')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDeleteInitiated} className="gap-2 text-xs font-medium text-destructive focus:text-destructive cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />{' '}{tr('Delete')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>}
          </div>
      </div>

      <ScheduleGoalDialog goal={goal} open={scheduling} onOpenChange={setScheduling} />

      {/* Milestones panel */}
      {showMilestones && (
        <div className="border-t border-border/40 px-4 py-3 space-y-2 bg-muted/30">
          {milestones.length === 0 && (
            <div className="space-y-1.5 pb-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{tr('Progress')}</p>
              <div className="flex gap-1">
                {PROGRESS_STEPS.map(step => (
                  <button
                    key={step}
                    onClick={() => setManualProgress(step)}
                    className={cn(
                      'flex-1 rounded-lg py-1.5 text-[11px] font-bold transition-all',
                      (goal.progress ?? 0) === step ? 'bg-violet-600 text-white' : 'bg-background border border-border/60 text-muted-foreground'
                    )}
                  >
                    {step}%
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground">{tr('Or break it into milestones below and progress follows them.')}</p>
            </div>
          )}

          {milestones.map(m => (
            <div key={m.id} className="flex items-center gap-2 group">
              <button onClick={() => toggleMilestoneDone(m.id, m.is_done)} className="shrink-0">
                {m.is_done
                  ? <CheckCircle2 className="w-4 h-4 text-green-500" />
                  : <Circle className="w-4 h-4 text-muted-foreground" />}
              </button>
              <span className={cn(
                'flex-1 text-[12px] font-medium leading-tight',
                m.is_done && 'line-through text-muted-foreground'
              )}>
                {tr(m.title)}
              </span>
              <button
                onClick={() => deleteMilestone(m.id)}
                aria-label={tr('Delete milestone')}
                className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-0.5 rounded hover:text-destructive"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}

          {addingMilestone ? (
            <div className="flex items-center gap-2 mt-1">
              <input
                ref={inputRef}
                autoFocus
                value={newMilestone}
                onChange={e => setNewMilestone(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') addMilestone(); if (e.key === 'Escape') { setAddingMilestone(false); setNewMilestone('') } }}
                placeholder={tr('Milestone title…')}
                className="flex-1 text-[12px] bg-background border border-border/60 rounded-lg px-2.5 py-1.5 outline-none focus:border-violet-400"
              />
              <button onClick={addMilestone} className="text-[11px] font-bold text-violet-600 hover:text-violet-700 px-1">
                {tr('Add')}
              </button>
              <button onClick={() => { setAddingMilestone(false); setNewMilestone('') }} className="text-[11px] text-muted-foreground">
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => { setAddingMilestone(true); setTimeout(() => inputRef.current?.focus(), 50) }}
              className="flex items-center gap-1 text-[11px] font-semibold text-violet-600 hover:text-violet-700 mt-1"
            >
              <Plus className="w-3 h-3" />{' '}{tr('Add milestone')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
