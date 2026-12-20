'use client'

import { useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { Check, RefreshCw } from 'lucide-react'
import { endsNextDay, type PlannerTask } from '@/lib/planner/tasks'
import { taskLook, type RoleLike, type VisionLike } from '@/lib/planner/roleLinks'
import { stepsOn, type StepChange } from '@/lib/planner/steps'
import { solidFor } from '@/lib/visions'
import { StepsList, StepsPill } from './EventSteps'
import { SharedFaces } from './SharedFaces'

type UserProfile = { id: string; name?: string; avatar_url?: string }

interface Props {
  dateKey: string
  tasks: PlannerTask[]            // already sorted by start
  userId: string | null
  completedTaskIds: string[]
  partnerCompletedIds: string[]
  rolesMap: Record<string, RoleLike>
  visionsMap: Record<string, VisionLike>
  goalTitles: Record<string, string>
  profilesMap: Record<string, UserProfile>
  partnerId?: string | null
  onOpen: (task: PlannerTask) => void
  onToggle: (taskId: string) => void
  onSteps: (task: PlannerTask, change: StepChange) => void
}

// The day's events as cards: time, tick, title, role (and goal). Your partner's events show
// their face and name; your own events you share with them show both your faces.
// Your own events fold out to their tasks for the day, one event at a time.
export default function DayTaskCards({ dateKey, tasks, userId, completedTaskIds, partnerCompletedIds, rolesMap, visionsMap, goalTitles, profilesMap, partnerId = null, onOpen, onToggle, onSteps }: Props) {
  const { tr } = useTranslation()
  const [unfolded, setUnfolded] = useState<string | null>(null)
  return (
    <>
      {tasks.map((task) => {
        const isPartnerTask = !!task.owner_id && task.owner_id !== userId
        const isDone = isPartnerTask ? partnerCompletedIds.includes(task.id) : completedTaskIds.includes(task.id)
        const vision = task.vision_id ? visionsMap[task.vision_id] : null
        const look = taskLook(task, rolesMap)
        const goalTitle = task.goal_id ? goalTitles[task.goal_id] : null
        const partner = isPartnerTask ? profilesMap[task.owner_id!] : null
        const sharedByMe = !isPartnerTask && task.visibility === 'shared' && !!partnerId

        const steps = stepsOn(task, dateKey)
        const open = !isPartnerTask && unfolded === task.id

        return (
          <div key={task.id} className={`rounded-3xl ${open ? 'bg-white shadow-sm dark:bg-slate-800' : ''}`}>
            <div
              onClick={() => !isPartnerTask && onOpen(task)}
              style={look.style}
              className={`relative overflow-hidden rounded-3xl p-4 ${look.className} ${isDone ? 'opacity-60' : ''} ${!isPartnerTask ? 'active:scale-[0.98] cursor-pointer' : 'cursor-default'} transition-all shadow-sm`}
            >
              <div className="absolute -bottom-5 -right-5 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />

              <div className="relative z-10">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest tabular-nums">
                      {task.start} — {task.end}{endsNextDay(task) && ' (+1)'}
                    </span>
                    {task.recurring && <RefreshCw className="w-3 h-3 text-white/40" />}
                  </div>
                  {isPartnerTask ? (
                    isDone && (
                      <div className="w-6 h-6 rounded-full bg-white/80 flex items-center justify-center">
                        <Check className="w-3 h-3 text-slate-600 stroke-[3]" />
                      </div>
                    )
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); onToggle(task.id) }}
                      aria-label={isDone ? tr('Mark not done') : tr('Mark done')}
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${isDone ? 'bg-white border-white' : 'border-white/50 hover:border-white'}`}
                    >
                      {isDone && <Check className="w-3 h-3 text-slate-600 stroke-[3]" />}
                    </button>
                  )}
                </div>

                <h3 className={`text-base font-black text-white leading-snug ${isDone ? 'line-through' : ''}`}>{task.text}</h3>

                {/* Role (and goal); older events show their vision. Beside it, who shares it */}
                {(look.role || (!task.role_id && vision) || sharedByMe) && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    {look.role ? (
                      <div className="flex min-w-0 max-w-full items-center gap-1.5 bg-white/20 backdrop-blur-sm rounded-full px-2.5 py-1 w-fit">
                        <span className="text-[10px]">{look.role.emoji ?? '🎯'}</span>
                        <span className="text-[10px] font-bold text-white/90 uppercase tracking-wide">{tr(look.role.name)}</span>
                        {goalTitle && <span className="min-w-0 truncate text-[10px] font-semibold text-white/75 normal-case">· {goalTitle}</span>}
                      </div>
                    ) : !task.role_id && vision ? (
                      <div className="flex min-w-0 items-center gap-1.5 bg-white/20 backdrop-blur-sm rounded-full px-2.5 py-1 w-fit">
                        <span className="text-[10px]">{vision.emoji}</span>
                        <span className="text-[10px] font-bold text-white/90 uppercase tracking-wide">{tr(vision.title)}</span>
                      </div>
                    ) : <span />}
                    {sharedByMe && <SharedFaces kind="ours" me={userId ? profilesMap[userId] : null} partner={profilesMap[partnerId!]} size={26} />}
                  </div>
                )}

                {isPartnerTask && (
                  <div className="mt-3">
                    <SharedFaces kind="theirs" me={null} partner={partner} size={32} />
                  </div>
                )}

                {!isPartnerTask && <StepsPill steps={steps} open={open} onToggle={() => setUnfolded(open ? null : task.id)} />}
              </div>
            </div>
            {open && <StepsList title={task.text} steps={steps} color={look.role ? solidFor(look.role.color) : '#475569'} onChange={change => onSteps(task, change)} />}
          </div>
        )
      })}
    </>
  )
}
