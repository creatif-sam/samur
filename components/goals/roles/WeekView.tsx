'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { appLocale, trNow } from '@/lib/i18n'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Loader2, Plus, Target, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Goal } from '@/lib/types'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import ScheduleGoalDialog from '@/components/goals/ScheduleGoalDialog'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { dayLoad, loadWeek, rockProgress, rockTarget, type RockProgress, type WeekDay } from '@/lib/planner/week'
import { NEEDS_UPDATE, groupRolesByCategory, isMissingRoles, loadRocks, sortRoles, weekLabel, weekStart, type Role, type RoleCategory, type WeeklyRock } from '@/lib/roles'

type RoleGoal = Goal & { role_id?: string | null }

// Covey's "sharpen the saw": renewal of body, mind, heart and spirit, kept apart from the roles
const SAW = { id: 'saw', name: 'Sharpen the saw', emoji: '🪚', color: '#0d9488' }
const SESSIONS = [1, 2, 3, 4, 5, 6, 7]

interface Section { id: string; name: string; emoji: string; color: string; roleId: string | null }

interface Props {
  userId: string
  ready: boolean
  roles: Role[]
  categories?: RoleCategory[]
  goals: RoleGoal[]
  // Rocks can be loaded by the caller (previews); otherwise they come from the database
  initialRocks?: WeeklyRock[]
  initialWeek?: string   // the Sunday to open on (the weekly review opens on the coming week)
  columns?: boolean      // roles side by side on a computer, where the page is wide enough
}

// The big rocks of one week, planned the way Covey teaches in Habit 3: identify your roles,
// select two or three goals for each, schedule them into the week, then adapt day by day.
// Only roles with a rock take up room; the others wait as a row of chips, and everything
// about one rock (sessions, time, removing it) is in its sheet.
export default function WeekView({ userId, ready, roles, categories = [], goals, initialRocks, initialWeek, columns }: Props) {
  const { tr } = useTranslation()
  const thisWeek = weekStart(toLocalDateKey(new Date()))
  const [week, setWeek] = useState(initialWeek ?? thisWeek)
  const [rocks, setRocks] = useState<WeeklyRock[]>(initialRocks ?? [])
  const [loading, setLoading] = useState(!initialRocks)
  const [carry, setCarry] = useState<WeeklyRock[]>([])
  const [scheduling, setScheduling] = useState<WeeklyRock | null>(null)
  const [adding, setAdding] = useState<Section | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  // Roles in category order (A, B, C…), the same as the Roles tab
  const active = useMemo(() => groupRolesByCategory(sortRoles(roles.filter(r => !r.is_archived)), categories).flatMap(g => g.roles), [roles, categories])
  const goalById = useMemo(() => Object.fromEntries(goals.map(g => [g.id, g])), [goals])

  // Sessions booked (and done) in the planner this week for each big rock, repeats included
  // The same days also show which days of the week have no room left
  const [progress, setProgress] = useState<RockProgress>({})
  const [days, setDays] = useState<WeekDay[]>([])
  const loadBooked = useCallback(async (w: string) => {
    setDays([])
    try {
      const loaded = await loadWeek(createClient(), userId, w)
      setDays(loaded)
      setProgress(rockProgress(loaded, userId))
    } catch { setDays([]) /* shown without progress */ }
  }, [userId])

  const load = useCallback(async (w: string) => {
    if (initialRocks) return
    void loadBooked(w)
    setLoading(true)
    try {
      const supabase = createClient()
      const [now, last] = await Promise.all([loadRocks(supabase, userId, w), loadRocks(supabase, userId, addDays(w, -7))])
      setRocks(now)
      // Unfinished rocks from last week that aren't here yet can be carried forward
      const here = new Set(now.map(r => `${r.role_id}|${r.text.toLowerCase()}`))
      setCarry(last.filter(r => !r.done && !here.has(`${r.role_id}|${r.text.toLowerCase()}`)))
    } catch (err) {
      toast.error(isMissingRoles(err instanceof Error ? err.message : String((err as { message?: string })?.message)) ? NEEDS_UPDATE : trNow('Couldn\'t load this week'))
    } finally {
      setLoading(false)
    }
  }, [userId, initialRocks, loadBooked])

  useEffect(() => { if (ready) void load(week) }, [ready, week, load])

  // Count only the rocks shown: those of active roles, and Sharpen the saw
  const activeIds = new Set(active.map(r => r.id))
  const shownRocks = rocks.filter(r => r.role_id === null || activeIds.has(r.role_id))
  const total = shownRocks.length
  const done = shownRocks.filter(r => r.done).length
  const booked = shownRocks.filter(r => r.done || (progress[r.id]?.booked ?? 0) >= rockTarget(r)).length

  async function add(roleId: string | null, text: string, goalId: string | null = null, target = 1) {
    const clean = text.trim().slice(0, 200)
    if (!clean) return false
    const sort = rocks.filter(r => r.role_id === roleId).length
    const row: Record<string, string | number | null> = { owner_id: userId, role_id: roleId, goal_id: goalId, week_start: week, text: clean, sort_order: sort }
    const supabase = createClient()
    let { data, error } = await supabase.from('weekly_rocks').insert(target > 1 ? { ...row, target } : row).select('*').single()
    // Before the sessions update the column isn't there: add it as one session and say why
    if (error && target > 1 && /target/.test(error.message) && isMissingRoles(error.message)) {
      ;({ data, error } = await supabase.from('weekly_rocks').insert(row).select('*').single())
      if (!error) toast(tr('Sessions need a quick database update first; this one counts as one session for now.'))
    }
    if (error || !data) { toast.error(isMissingRoles(error?.message) ? NEEDS_UPDATE : tr('Couldn\'t add it')); return false }
    setRocks(prev => [...prev, data as WeeklyRock])
    return true
  }

  async function toggle(rock: WeeklyRock) {
    const next = !rock.done
    const doneAt = next ? new Date().toISOString() : null
    setRocks(prev => prev.map(r => (r.id === rock.id ? { ...r, done: next, done_at: doneAt } : r)))
    const { data, error } = await createClient().from('weekly_rocks').update({ done: next, done_at: doneAt }).eq('id', rock.id).select('id')
    if (error || !data?.length) {
      setRocks(prev => prev.map(r => (r.id === rock.id ? rock : r)))
      toast.error(tr('Couldn\'t save that tick'))
    }
  }

  // How many sessions a rock needs this week; existing rocks can be changed too
  async function setTarget(rock: WeeklyRock, target: number) {
    if (rockTarget(rock) === target) return
    setRocks(prev => prev.map(r => (r.id === rock.id ? { ...r, target } : r)))
    const { data, error } = await createClient().from('weekly_rocks').update({ target }).eq('id', rock.id).select('id')
    if (error || !data?.length) {
      setRocks(prev => prev.map(r => (r.id === rock.id ? rock : r)))
      toast.error(error && /target/.test(error.message) && isMissingRoles(error.message)
        ? tr('Sessions need a quick database update first: run the rock sessions migration in Supabase.')
        : tr('Couldn\'t save that change'))
    }
  }

  async function remove(rock: WeeklyRock) {
    setRocks(prev => prev.filter(r => r.id !== rock.id))
    const { data, error } = await createClient().from('weekly_rocks').delete().eq('id', rock.id).select('id')
    if (error || !data?.length) {
      setRocks(prev => [...prev, rock])
      toast.error(tr('Couldn\'t remove it'))
    }
  }

  async function carryForward() {
    const supabase = createClient()
    const rows = carry.map((r, i) => ({ owner_id: userId, role_id: r.role_id, goal_id: r.goal_id, week_start: week, text: r.text, sort_order: rocks.length + i }))
    const { data, error } = await supabase.from('weekly_rocks').insert(rows).select('*')
    if (error || !data) { toast.error(tr('Couldn\'t bring them forward')); return }
    setRocks(prev => [...prev, ...(data as WeeklyRock[])])
    setCarry([])
    toast.success(tr('{dataCount} brought forward from last week', { dataCount: data.length }))
  }

  if (!ready) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
        <p className="font-bold">{tr('Weekly planning is almost ready')}</p>
        <p className="mt-1 text-xs">{tr('It needs the roles database update. Run the roles migration in Supabase.')}</p>
      </div>
    )
  }

  const sections: Section[] = [
    ...active.map(r => ({ id: r.id, name: r.name, emoji: r.emoji ?? '🎯', color: r.color, roleId: r.id as string | null })),
    { ...SAW, roleId: null },
  ]
  const rocksOf = (s: Section) => rocks.filter(r => (r.role_id ?? null) === s.roleId)
  const filled = sections.filter(s => rocksOf(s).length > 0)
  const empty = sections.filter(s => rocksOf(s).length === 0)
  const opened = shownRocks.find(r => r.id === openId)

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight tracking-tight">{week === thisWeek ? tr('This week') : week < thisWeek ? tr('Past week') : tr('Coming week')}</h2>
            <p className="text-[13px] text-muted-foreground">
              {weekLabel(week)}{total > 0 && <> · {tr('{done} of {total} done', { done: done, total: total })}</>}
            </p>
          </div>
          <button onClick={() => setWeek(w => addDays(w, -7))} aria-label={tr('Previous week')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/60 hover:bg-muted"><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={() => setWeek(w => addDays(w, 7))} aria-label={tr('Next week')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/60 hover:bg-muted"><ChevronRight className="h-5 w-5" /></button>
        </div>
        {total > 0 && (
          <div className="h-1 overflow-hidden rounded-full bg-foreground/10">
            <div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        )}
        {week !== thisWeek && !initialWeek && (
          <button onClick={() => setWeek(thisWeek)} className="text-sm font-semibold text-violet-700 dark:text-violet-300">{tr('Back to this week')}</button>
        )}
      </div>

      {!loading && active.length > 0 && (
        <Steps
          roles={active.length}
          planned={active.filter(r => rocks.some(k => k.role_id === r.id)).length}
          rocks={total}
          booked={booked}
          today={week === thisWeek ? todaySessions(days, toLocalDateKey(new Date()), userId) : null}
        />
      )}

      {carry.length > 0 && !loading && (
        <div className="flex min-h-11 items-center gap-3 text-sm">
          <p className="min-w-0 flex-1 text-muted-foreground">{tr('{carryCount} big {carryCount:rock|rocks} from last week {carryCount:is|are} unfinished.', { carryCount: carry.length })}</p>
          <button onClick={carryForward} className="h-9 shrink-0 rounded-full bg-violet-100 px-3.5 text-[13px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{tr('Bring forward')}</button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {filled.length > 0 && (
            <div className={cn('grid gap-x-10 gap-y-5', columns && filled.length > 1 && 'lg:grid-cols-2')}>
              {filled.map(s => (
                <section key={s.id} className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted-foreground">{s.emoji} {tr(s.name)}</h3>
                    <button onClick={() => setAdding(s)} aria-label={tr('Add a big rock for {name}', { name: tr(s.name) })} className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><Plus className="h-4 w-4" /></button>
                  </div>
                  <ul>
                    {rocksOf(s).map(r => (
                      <li key={r.id}>
                        <RockLine rock={r} color={s.color} progress={progress[r.id]} goal={r.goal_id ? goalById[r.goal_id] : undefined}
                          onToggle={() => toggle(r)} onOpen={() => setOpenId(r.id)} onSchedule={() => setScheduling(r)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {active.length === 0 && <p className="text-sm text-muted-foreground">{tr('Add your roles in the Roles tab first; each one gets its own big rocks here.')}</p>}

          {empty.length > 0 && (
            <section>
              {total === 0
                ? <p className="mb-3 text-[15px] font-semibold">{tr('Choose two or three big rocks for each role.')}</p>
                : <h3 className="mb-2.5 text-[13px] font-semibold text-muted-foreground">{tr('No big rock yet')}</h3>}
              <div className="flex flex-wrap gap-2">
                {empty.map(s => (
                  <button key={s.id} onClick={() => setAdding(s)} aria-label={tr('Add a big rock for {name}', { name: tr(s.name) })} className="flex h-10 max-w-full items-center gap-1.5 rounded-full bg-muted/60 pl-3.5 pr-3 text-[13px] font-semibold hover:bg-muted">
                    <span className="truncate">{s.emoji} {tr(s.name)}</span><Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {total > 0 && week >= thisWeek && <SpaceNote days={days} from={week === thisWeek ? toLocalDateKey(new Date()) : week} userId={userId} />}
        </>
      )}

      {adding && (
        <AddRock
          section={adding}
          goals={adding.roleId ? goals.filter(g => g.role_id === adding.roleId && g.status !== 'done' && g.owner_id === userId && !rocks.some(r => r.goal_id === g.id)) : []}
          onClose={() => setAdding(null)}
          onAdd={(text, goalId, target) => add(adding.roleId, text, goalId, target)}
        />
      )}

      {opened && (
        <RockSheet
          rock={opened}
          section={sections.find(s => s.roleId === (opened.role_id ?? null)) ?? { ...SAW, roleId: null }}
          goal={opened.goal_id ? goalById[opened.goal_id] : undefined}
          progress={progress[opened.id]}
          onClose={() => setOpenId(null)}
          onTarget={n => setTarget(opened, n)}
          onSchedule={() => setScheduling(opened)}
          onRemove={() => remove(opened)}
        />
      )}

      {scheduling && (
        <ScheduleGoalDialog
          goal={{
            title: scheduling.text,
            vision_id: scheduling.goal_id ? goalById[scheduling.goal_id]?.vision_id : undefined,
            role_id: scheduling.role_id,
            goal_id: scheduling.goal_id,
            rock_id: scheduling.id,
          }}
          role={(() => { const s = sections.find(x => x.roleId === (scheduling.role_id ?? null)); return s && s.roleId ? { name: s.name, color: s.color } : null })()}
          initialDay={week === thisWeek ? toLocalDateKey(new Date()) : week}
          open
          onOpenChange={o => { if (!o) setScheduling(null) }}
          onScheduled={() => { setProgress(prev => ({ ...prev, [scheduling.id]: { booked: (prev[scheduling.id]?.booked ?? 0) + 1, done: prev[scheduling.id]?.done ?? 0 } })); void loadBooked(week) }}
        />
      )}
    </div>
  )
}

type Progress = RockProgress[string] | undefined

// Sessions of big rocks booked for today: what to look at first when adapting the day
function todaySessions(days: WeekDay[], today: string, userId: string) {
  const day = days.find(d => d.day === today)
  return day ? day.tasks.filter(t => t.rock_id && (!t.owner_id || t.owner_id === userId)).length : 0
}

// Covey's four steps for the week, each with where it stands: one quiet row (two on a phone), no extra cards.
function Steps({ roles, planned, rocks, booked, today }: { roles: number; planned: number; rocks: number; booked: number; today: number | null }) {
  const { tr } = useTranslation()
  const steps: { label: string; status: string; done: boolean; href?: string }[] = [
    { label: tr('Roles'), status: tr('{n} {n:role|roles}', { n: roles }), done: roles > 0 },
    { label: tr('Goals'), status: rocks === 0 ? tr('None yet') : tr('{planned} of {roles} roles', { planned, roles }), done: rocks > 0 && planned === roles },
    { label: tr('Schedule'), status: rocks === 0 ? '–' : tr('{booked} of {rocks} booked', { booked, rocks }), done: rocks > 0 && booked === rocks },
    today === null
      ? { label: tr('Adapt daily'), status: tr('Each morning'), done: false }
      : { label: tr('Adapt daily'), status: today > 0 ? tr('{n} today', { n: today }) : tr('Open today'), done: false, href: '/protected/planner' },
  ]
  return (
    <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {steps.map((s, i) => {
        const body = (
          <>
            <span className="flex items-center gap-1.5">
              <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold', s.done ? 'bg-violet-600 text-white' : 'bg-foreground/10 text-muted-foreground')}>
                {s.done ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
              </span>
              <span className="truncate text-[13px] font-semibold">{s.label}</span>
            </span>
            <span className={cn('mt-0.5 block truncate text-xs', s.href ? 'text-violet-700 dark:text-violet-300' : 'text-muted-foreground')}>{s.status}</span>
          </>
        )
        return (
          <li key={s.label} className="min-w-0">
            {s.href
              ? <Link href={s.href} className="block rounded-2xl bg-muted/50 px-2.5 py-2 hover:bg-muted">{body}</Link>
              : <div className="rounded-2xl bg-muted/50 px-2.5 py-2">{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}

// Leave room for people and surprises: name the days still ahead that have no free time left
function SpaceNote({ days, from, userId }: { days: WeekDay[]; from: string; userId: string }) {
  const { tr } = useTranslation()
  const full = days.filter(d => d.day >= from && dayLoad(d.tasks.filter(t => !t.owner_id || t.owner_id === userId)).full)
  if (full.length === 0) return null
  const names = full.map(d => parseDateKey(d.day).toLocaleDateString(appLocale(), { weekday: 'long' }))
  const joined = names.length === 1 ? names[0] : tr('{first} and {last}', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] })
  const list = joined.charAt(0).toUpperCase() + joined.slice(1)   // French weekdays are lower case
  return (
    <p className="text-[13px] leading-snug text-muted-foreground">
      {tr('{days} {n:has|have} no free time left. Leave some room for people and surprises.', { days: list, n: full.length })}
    </p>
  )
}

function RockLine({ rock, color, progress, goal, onToggle, onOpen, onSchedule }: {
  rock: WeeklyRock
  color: string
  progress: Progress
  goal?: RoleGoal
  onToggle: () => void
  onOpen: () => void
  onSchedule: () => void
}) {
  const { tr } = useTranslation()
  const target = rockTarget(rock)
  const booked = progress?.booked ?? 0
  const details = [
    target > 1 ? tr('{done} of {target} sessions', { done: Math.min(progress?.done ?? 0, target), target }) : null,
    booked >= target ? tr('Booked') : booked > 0 ? tr('{n} booked', { n: booked }) : null,
    goal && goal.title !== rock.text ? tr(goal.title) : null,
  ].filter(Boolean)

  return (
    <div className="-mx-2 flex items-center gap-1 rounded-2xl hover:bg-muted/50">
      <button role="checkbox" aria-checked={rock.done} aria-label={rock.text} onClick={onToggle} className="grid h-12 w-11 shrink-0 place-items-center">
        <span className={cn('grid h-6 w-6 place-items-center rounded-lg border-2', rock.done ? 'border-transparent' : 'border-muted-foreground/40')} style={rock.done ? { backgroundColor: color } : undefined}>
          {rock.done && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
        </span>
      </button>
      <button onClick={onOpen} aria-haspopup="dialog" className="min-w-0 flex-1 py-2.5 text-left">
        <span className={cn('line-clamp-2 text-[15px] leading-snug', rock.done && 'text-muted-foreground line-through')}>{rock.text}</span>
        {!rock.done && details.length > 0 && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{details.join(' · ')}</span>}
      </button>
      {!rock.done && booked < target && (
        <button onClick={onSchedule} aria-label={tr('Book time for {text}', { text: rock.text })} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
          <CalendarPlus className="h-[18px] w-[18px]" />
        </button>
      )}
    </div>
  )
}

// How many times this week: one tap on a number
function SessionPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { tr } = useTranslation()
  return (
    <div>
      <p className="mb-2 text-[13px] font-semibold text-muted-foreground">{tr('Sessions this week')}</p>
      <div className="grid grid-cols-7 gap-1.5">
        {SESSIONS.map(n => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={value === n}
            className={cn('h-10 rounded-full text-sm font-semibold transition', value === n ? 'bg-violet-600 text-white' : 'bg-muted/60 hover:bg-muted')}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

function RockSheet({ rock, section, goal, progress, onClose, onTarget, onSchedule, onRemove }: {
  rock: WeeklyRock
  section: Section
  goal?: RoleGoal
  progress: Progress
  onClose: () => void
  onTarget: (n: number) => void
  onSchedule: () => void
  onRemove: () => void
}) {
  const { tr } = useTranslation()
  const leave = (then: () => void) => () => { onClose(); then() }
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <DialogDescription className="text-[13px]">{section.emoji} {tr(section.name)}</DialogDescription>
          <DialogTitle className="mt-1 text-xl font-bold leading-tight tracking-tight">{rock.text}</DialogTitle>
          {!!progress?.booked && <p className="mt-1 text-[13px] text-muted-foreground">{tr('{done} of {target} sessions done · {booked} booked', { done: Math.min(progress.done, rockTarget(rock)), target: rockTarget(rock), booked: progress.booked })}</p>}
        </div>
        <button onClick={onClose} aria-label={tr('Close')} className="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
      </div>
      {goal && (
        <Link href={`/protected/goals/${goal.id}`} className="flex min-h-11 items-center gap-2.5 text-[15px] hover:underline">
          <Target className="h-[18px] w-[18px] shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{tr(goal.title)}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      )}
      <SessionPicker value={rockTarget(rock)} onChange={onTarget} />
      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={leave(onSchedule)} className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-violet-100 px-2 text-sm font-semibold text-violet-700 hover:bg-violet-200/70 dark:bg-violet-950 dark:text-violet-300">
          <CalendarPlus className="h-4 w-4 shrink-0" />{' '}{tr('Book time')}
        </button>
        <button onClick={leave(onRemove)} className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-muted px-2 text-sm font-semibold text-red-600 hover:bg-muted/70 dark:text-red-400">
          <Trash2 className="h-4 w-4 shrink-0" />{' '}{tr('Remove')}
        </button>
      </div>
    </BottomSheet>
  )
}

function AddRock({ section, goals, onClose, onAdd }: {
  section: Section
  goals: RoleGoal[]
  onClose: () => void
  onAdd: (text: string, goalId: string | null, target: number) => Promise<boolean>
}) {
  const { tr } = useTranslation()
  const [text, setText] = useState('')
  const [goalId, setGoalId] = useState<string | null>(null)
  const [target, setTarget] = useState(1)
  const [busy, setBusy] = useState(false)
  const isSaw = section.roleId === null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const ok = await onAdd(text, goalId, target)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose() }}>
      <DialogContent className="rounded-[28px] p-5 sm:max-w-md sm:p-6 [&>*]:min-w-0">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-xl font-bold tracking-tight">{section.emoji} {tr(section.name)}</DialogTitle>
          <DialogDescription className="text-[13px]">
            {isSaw ? tr('Renewal for body, mind, heart and spirit: rest, exercise, reading, prayer, time with friends.') : tr('Important, not urgent: what matters most this week')}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <input autoFocus value={text} onChange={e => { setText(e.target.value); if (!e.target.value) setGoalId(null) }} maxLength={200} aria-label={tr('Big rock')}
            placeholder={isSaw ? tr('e.g. Run three times') : tr('Big rock')} className="h-12 w-full rounded-2xl bg-muted/60 px-4 text-base outline-none focus:ring-2 focus:ring-violet-400" />
          {goals.length > 0 && (
            <div>
              <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{tr('Or tie it to a goal')}</p>
              <ul className="max-h-44 overflow-y-auto">
                {goals.map(g => (
                  <li key={g.id}>
                    <button type="button" onClick={() => { setText(g.title); setGoalId(g.id) }} aria-pressed={goalId === g.id} className="flex min-h-11 w-full items-center gap-2.5 text-left text-[15px]">
                      <Target className="h-[18px] w-[18px] shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{tr(g.title)}</span>
                      {goalId === g.id && <Check className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <SessionPicker value={target} onChange={setTarget} />
          <button type="submit" disabled={busy || !text.trim()} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-violet-600 text-sm font-semibold text-white disabled:opacity-40">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Add')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
