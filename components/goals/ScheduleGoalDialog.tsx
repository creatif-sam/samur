'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, Repeat, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { appLocale } from '@/lib/i18n'
import { weekStart } from '@/lib/roles'
import { addTaskToDay } from '@/lib/planner/addTask'
import { bookInto, canTakePart, leftOver, repeatKind, roleEventsIn } from '@/lib/planner/roleTime'
import { formatMinutes, parseMinutes, taskSpan, type PlannerTask } from '@/lib/planner/tasks'
import { weekDays } from '@/lib/planner/week'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { Goal } from '@/lib/types'

const DURATIONS = [30, 60, 90, 120]
type Mode = 'new' | 'replace' | 'part'

const span = (s: number, e: number) => `${formatMinutes(s)}–${formatMinutes(e % 1440)}`
const durationLabel = (d: number) => (d < 60 ? `${d}m` : `${Math.floor(d / 60)}h${d % 60 ? ` ${d % 60}` : ''}`)
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const weekdayName = (weekday: number) => new Date(2026, 0, 4 + weekday).toLocaleDateString(appLocale(), { weekday: 'long' })   // Jan 4 2026 is a Sunday

export interface ScheduleRole { name: string; color: string }

// Book time in the planner for a goal or a big rock; the event is linked to its role and goal.
// The day is picked from its week, where a dot marks the days the role already has time. On
// such a day the booking can be a new event, take that event's place, or take part of its hours.
export default function ScheduleGoalDialog({ goal, open, onOpenChange, onScheduled, role: givenRole, initialDay }: {
  goal: Pick<Goal, 'title' | 'vision_id'> & { id?: string; role_id?: string | null; goal_id?: string | null; rock_id?: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  onScheduled?: () => void
  role?: ScheduleRole | null   // the role's name and colour, when the caller has them
  initialDay?: string          // the day to open on (a big rock of another week opens in its week)
}) {
  const { tr } = useTranslation()
  const router = useRouter()
  const now = new Date()
  const today = toLocalDateKey(now)
  const [day, setDay] = useState(initialDay ?? today)
  const [start, setStart] = useState(formatMinutes(Math.min((now.getHours() + 1) * 60, 22 * 60)))
  const [duration, setDuration] = useState(60)
  const [saving, setSaving] = useState(false)
  const roleId = goal.role_id ?? null

  // The role's name and colour (fetched when the caller didn't pass them)
  const [fetchedRole, setFetchedRole] = useState<ScheduleRole | null>(null)
  useEffect(() => {
    if (!open || !roleId || givenRole) return
    let live = true
    void createClient().from('roles').select('name, color').eq('id', roleId).maybeSingle()
      .then(({ data }) => { if (live && data) setFetchedRole(data as ScheduleRole) })
    return () => { live = false }
  }, [open, roleId, givenRole])
  const role = givenRole ?? fetchedRole
  const color = role?.color ?? '#7c3aed'

  // The week shown, and the role's events on each of its days
  const week = weekStart(day)
  const [byDay, setByDay] = useState<Record<string, PlannerTask[]>>({})
  useEffect(() => {
    setByDay({})
    if (!open || !roleId) return
    let live = true
    void (async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const found = await roleEventsIn(supabase, user.id, week, addDays(week, 6), roleId).catch(() => ({}))
      if (live) setByDay(found)
    })()
    return () => { live = false }
  }, [open, week, roleId])

  // What to do with the role's time that day
  const events = byDay[day] ?? []
  const [mode, setMode] = useState<Mode>('new')
  const [pickedId, setPickedId] = useState<string | null>(null)
  useEffect(() => { setMode('new'); setPickedId(null) }, [day])
  const picked = events.find(e => e.id === pickedId) ?? events[0] ?? null
  const whole = picked ? taskSpan(picked) : null
  const using = mode !== 'new' && picked && whole ? { event: picked, span: whole } : null

  // Using part: the start stays inside the event, and the length fits before its end
  const partStart = whole ? Math.min(Math.max(parseMinutes(start), whole.start), whole.end - 15) : 0
  const room = whole ? whole.end - partStart : 0
  const partLengths = useMemo(() => Array.from(new Set([...DURATIONS.filter(d => d < room), room])), [room])
  const partLength = Math.min(duration, room)

  const from = using ? (mode === 'replace' ? using.span.start : partStart) : parseMinutes(start)
  const to = using ? (mode === 'replace' ? using.span.end : partStart + partLength) : from + duration
  const time = span(from, to)

  function choose(next: Mode) {
    setMode(next)
    if (next === 'part' && whole) {
      setStart(formatMinutes(whole.start))
      setDuration(Math.min(60, whole.end - whole.start))
    }
  }
  const step = (by: number) => setStart(formatMinutes(((mode === 'part' ? partStart : parseMinutes(start)) + by + 1440) % 1440))

  async function save() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const booked: PlannerTask = {
      id: crypto.randomUUID(),
      text: goal.title,
      start: formatMinutes(from),
      end: formatMinutes(to % 1440),
      completed: false,
      vision_id: goal.vision_id ?? undefined,
      role_id: goal.role_id ?? undefined,
      // A goal passes its own id; a big rock passes the goal it belongs to
      goal_id: goal.goal_id ?? goal.id ?? undefined,
      rock_id: goal.rock_id,
      visibility: 'private',
      owner_id: user.id,
      // A booking in place of an event keeps its reminder
      ...(using && using.event.reminder !== undefined ? { reminder: using.event.reminder } : {}),
    }
    setSaving(true)
    try {
      if (using) await bookInto(supabase, user.id, day, using.event, booked, () => crypto.randomUUID())
      else await addTaskToDay(supabase, user.id, day, booked)
      window.dispatchEvent(new Event('planner:changed'))
      onScheduled?.()
      onOpenChange(false)
      toast.success(using ? tr('Booked in place of {title}', { title: using.event.text }) : tr('Time booked in your planner'), {
        action: { label: tr('Open planner'), onClick: () => router.push('/protected/planner') },
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tr('Couldn\'t add it to your planner'))
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  const dayName = capital(parseDateKey(day).toLocaleDateString(appLocale(), { weekday: 'long', month: 'long', day: 'numeric' }))
  const weekdayOfDay = parseDateKey(day).toLocaleDateString(appLocale(), { weekday: 'long' })
  const repeatText = (e: PlannerTask) => {
    const r = repeatKind(e)
    return !r ? null : r.kind === 'daily' ? tr('every day') : r.kind === 'weekday' ? tr('every {day}', { day: weekdayName(r.weekday) }) : tr('repeats')
  }
  const options: { id: Mode; label: string; hint: string }[] = picked ? [
    { id: 'new', label: tr('Add a new event'), hint: tr('Both stay in your day') },
    { id: 'replace', label: tr('Use this time instead'), hint: picked.recurring ? tr('On {day} only; the other days stay', { day: weekdayOfDay }) : tr('It comes off your planner that day') },
    ...(canTakePart(picked) ? [{ id: 'part' as Mode, label: tr('Use part of it'), hint: tr('Choose the hours you need') }] : []),
  ] : []
  const lengths = mode === 'part' ? partLengths : DURATIONS
  const shownLength = mode === 'part' ? partLength : duration
  const keeps = using && mode === 'part' ? leftOver(using.event, partStart, partStart + partLength).map(p => span(p.start, p.end)) : []
  const hasDots = weekDays(week).some(d => (byDay[d]?.length ?? 0) > 0)

  return (
    <BottomSheet onClose={() => onOpenChange(false)}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <DialogDescription className="flex items-center gap-1.5 text-[13px]">
            {role && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
            {role ? tr('{role} · Book time', { role: tr(role.name) }) : tr('Book time')}
          </DialogDescription>
          <DialogTitle className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight">{tr(goal.title)}</DialogTitle>
        </div>
        <button onClick={() => onOpenChange(false)} aria-label={tr('Close')} className="-mr-1 -mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/70 text-muted-foreground hover:bg-muted"><X className="h-[18px] w-[18px]" /></button>
      </div>

      {/* The day, from its week */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted-foreground">{dayName}</p>
          <button onClick={() => setDay(d => addDays(d, -7))} aria-label={tr('Previous week')} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={() => setDay(d => addDays(d, 7))} aria-label={tr('Next week')} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays(week).map(d => {
            const date = parseDateKey(d)
            const on = d === day
            const dot = (byDay[d]?.length ?? 0) > 0
            return (
              <button key={d} onClick={() => setDay(d)} aria-pressed={on}
                aria-label={`${capital(date.toLocaleDateString(appLocale(), { weekday: 'long' }))} ${date.getDate()}` + (dot && role ? `, ${tr('{role} has time', { role: tr(role.name) })}` : '')}
                className={cn('flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-[18px] transition', on ? 'bg-violet-600 text-white' : 'bg-muted/60 hover:bg-muted', d === today && !on && 'ring-1 ring-inset ring-violet-400')}>
                <span className={cn('text-[11px]', on ? 'text-white/85' : 'text-muted-foreground')}>{date.toLocaleDateString(appLocale(), { weekday: 'narrow' })}</span>
                <span className="text-[15px] font-semibold tabular-nums">{date.getDate()}</span>
                <span className="h-[5px] w-[5px] rounded-full" style={{ backgroundColor: dot ? (on ? '#ffffff' : color) : 'transparent' }} />
              </button>
            )
          })}
        </div>
        {hasDots && role && <p className="text-xs text-muted-foreground">{tr('A dot: {role} already has time that day', { role: tr(role.name) })}</p>}
      </div>

      {/* The role's time that day, and what to do with it */}
      {picked && (
        <div className="rounded-[22px] border px-4 pb-1.5 pt-3" style={{ backgroundColor: `${color}12`, borderColor: `${color}40` }}>
          {events.map(e => {
            const s = taskSpan(e)
            const sel = events.length > 1 && e.id === picked.id
            const Row = events.length > 1 ? 'button' : 'div'
            return (
              <Row key={e.id} {...(events.length > 1 ? { type: 'button' as const, onClick: () => { setPickedId(e.id); if (mode === 'part' && !canTakePart(e)) setMode('replace') }, 'aria-pressed': sel } : {})}
                className={cn('flex w-full items-center gap-2.5 pb-2.5 text-left', events.length > 1 && !sel && 'opacity-60')}>
                {e.recurring ? <Repeat className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{e.text}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[span(s.start, s.end), repeatText(e)].filter(Boolean).join(' · ')}</span>
                </span>
              </Row>
            )
          })}
          <div role="radiogroup" aria-label={tr('What to do with this time')} className="border-t" style={{ borderColor: `${color}40` }}>
            {options.map(o => (
              <button key={o.id} type="button" role="radio" aria-checked={mode === o.id} onClick={() => choose(o.id)} className="flex min-h-[52px] w-full items-center gap-3 py-1 text-left">
                <span className={cn('h-[22px] w-[22px] shrink-0 rounded-full', mode === o.id ? 'border-[7px] border-violet-600' : 'border-2 border-muted-foreground/40')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* The hours */}
      {mode !== 'replace' && (
        <div className="space-y-3">
          {mode === 'part' && whole && (
            <div className="relative h-9 overflow-hidden rounded-xl" style={{ backgroundColor: `${color}26` }} aria-hidden>
              <div className="absolute inset-y-0 grid place-items-center rounded-[10px] bg-violet-600 text-xs font-bold text-white"
                style={{ left: `${((partStart - whole.start) / (whole.end - whole.start)) * 100}%`, width: `${(partLength / (whole.end - whole.start)) * 100}%` }}>
                {partLength / (whole.end - whole.start) >= 0.3 ? time : ''}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => step(-15)} aria-label={tr('15 minutes earlier')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/70 hover:bg-muted"><Minus className="h-4 w-4" /></button>
            <input type="time" value={mode === 'part' ? formatMinutes(partStart) : start} onChange={e => e.target.value && setStart(e.target.value)} aria-label={tr('Start')}
              className="h-10 min-w-0 flex-1 bg-transparent text-center text-xl font-bold tabular-nums outline-none [&::-webkit-calendar-picker-indicator]:hidden" />
            <button type="button" onClick={() => step(15)} aria-label={tr('15 minutes later')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted/70 hover:bg-muted"><Plus className="h-4 w-4" /></button>
          </div>
          <div className="flex gap-1.5" role="radiogroup" aria-label={tr('How long')}>
            {lengths.map(d => (
              <button key={d} type="button" role="radio" aria-checked={shownLength === d} onClick={() => setDuration(d)}
                className={cn('h-10 flex-1 rounded-full text-[13px] font-semibold', shownLength === d ? 'bg-violet-600 text-white' : 'bg-muted/60 hover:bg-muted')}>
                {durationLabel(d)}
              </button>
            ))}
          </div>
          {mode === 'part' && using && (
            <p className="text-[13px] leading-snug text-muted-foreground">
              {keeps.length
                ? tr('{title} keeps {times}.', { title: using.event.text, times: keeps.length === 1 ? keeps[0] : tr('{first} and {last}', { first: keeps[0], last: keeps[1] }) })
                : tr('Takes all of {title}.', { title: using.event.text })}
            </p>
          )}
        </div>
      )}

      <button onClick={save} disabled={saving} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-violet-600 text-[15px] font-bold text-white disabled:opacity-60">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {mode === 'replace' ? tr('Book {time} instead', { time }) : mode === 'part' ? tr('Book {time}', { time }) : tr('Add {time}', { time })}
      </button>
    </BottomSheet>
  )
}
