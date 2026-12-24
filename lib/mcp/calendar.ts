import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, daysBetween, parseDateKey, zonedNow } from '@/lib/dates'
import { changeDay } from '@/lib/planner/addTask'
import {
  endsNextDay, formatMinutes, freeGaps, occursOn, overlapping, parseMinutes, reminderMinutes, sortByStart, taskDuration, withException,
  type PlannerRecurrence, type PlannerTask,
} from '@/lib/planner/tasks'
import { addStep, carrySteps, newStep, removeStep, setStepDone, stepsOn, withSteps, type StepChange } from '@/lib/planner/steps'
import { finishedRockIds, hideFinishedRockSessions, loadDays } from '@/lib/planner/week'
import { loadRoles, type Role } from '@/lib/roles'

// What a connected AI app can do with the planner: the same events and the same rules as the
// planner itself, for the signed-in user only. A partner's shared events are never included.

export interface CalendarUser {
  supabase: SupabaseClient // queries as the user, so the database's own access rules apply
  userId: string
  timeZone: string | undefined // event times are the user's local times; the server runs in UTC
  language?: string            // 'fr' or 'en': for words written into the user's data, like a debt payment's title
  currency?: string            // 'MAD', 'USD' ...: the money amounts' currency, from the profile
}

// A problem the AI app can explain or correct, as opposed to something breaking
export class CalendarError extends Error {}

const MOST_TASKS = 50

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export interface Repeat {
  unit: 'day' | 'week' | 'month'
  interval?: number
  weekdays?: Weekday[]
  until?: string
}

export interface EventInput {
  title: string
  date: string
  start: string
  end: string
  reminder?: number | null
  role?: string
  repeat?: Repeat
  tasks?: string[]
}

export interface EventChanges {
  title?: string
  new_date?: string
  start?: string
  end?: string
  reminder?: number | null
  role?: string
}

export const localNow = (user: Pick<CalendarUser, 'timeZone'>) => {
  const { dateKey, minutes } = zonedNow(user.timeZone)
  return { today: dateKey, time: formatMinutes(minutes), minutes, time_zone: user.timeZone ?? 'UTC (the user has no time zone saved)' }
}

const clock = ({ today, time, time_zone }: ReturnType<typeof localNow>) => ({ today, time, time_zone })

const weekdayOf = (day: string) => WEEKDAYS[parseDateKey(day).getDay()]

function checkDay(day: string) {
  // 2026-02-31 looks right but isn't a date
  if (addDays(day, 0) !== day) throw new CalendarError(`${day} is not a real date.`)
}

function checkRange(from: string, to: string, most: number) {
  checkDay(from)
  checkDay(to)
  if (to < from) throw new CalendarError('The last day comes before the first day.')
  if (daysBetween(from, to) >= most) throw new CalendarError(`That is too many days at once. Ask for ${most} days or fewer.`)
}

function checkTimes(start: string, end: string) {
  if (start === end) throw new CalendarError('An event cannot start and end at the same time.')
}

// The user's own events for each day, without sessions left over from a finished big rock
async function ownDays({ supabase, userId }: CalendarUser, from: string, to: string) {
  const days = await loadDays(supabase, userId, from, to)
  const done = await finishedRockIds(supabase, days.flatMap(d => d.tasks.map(t => t.rock_id)))
  return days.map(d => ({
    day: d.day,
    completed: d.completed,
    tasks: sortByStart(hideFinishedRockSessions(d.tasks, done, d.completed).filter(t => !t.owner_id || t.owner_id === userId)),
  }))
}

const isBooking = (task: PlannerTask) => task.id.startsWith('booking-')

function describe(task: PlannerTask, day: string, completed: string[], roles: Role[]) {
  const role = roles.find(r => r.id === task.role_id)
  const reminder = reminderMinutes(task)
  const steps = stepsOn(task, day)
  return {
    id: task.id,
    date: day,
    title: task.text,
    start: task.start,
    end: task.end,
    ...(endsNextDay(task) ? { ends_next_day: true } : {}),
    done: completed.includes(task.id),
    reminder: reminder === null ? 'none' : `${reminder} minutes before`,
    ...(role ? { role: role.name } : {}),
    ...(task.recurring ? { repeats: describeRepeat(task.recurring, task.source_day ?? day) } : {}),
    ...(isBooking(task) ? { booked_by_guest: true } : {}),
    ...(steps.length ? { tasks: steps } : {}),
  }
}

function describeRepeat(rule: PlannerRecurrence, sourceDay: string) {
  const every = rule.interval > 1 ? `every ${rule.interval} ${rule.unit}s` : `every ${rule.unit}`
  const days = rule.unit === 'week' ? ` on ${(rule.daysOfWeek?.length ? rule.daysOfWeek : [parseDateKey(sourceDay).getDay()]).map(d => WEEKDAYS[d]).join(', ')}` : ''
  return `${every}${days}${rule.until ? ` until ${rule.until}` : ''}`
}

async function findRole(user: CalendarUser, name: string) {
  const { roles } = await loadRoles(user.supabase, user.userId)
  const active = roles.filter(r => !r.is_archived)
  const role = active.find(r => r.name.trim().toLowerCase() === name.trim().toLowerCase())
  if (!role) throw new CalendarError(`There is no role called "${name}". The roles are: ${active.map(r => r.name).join(', ') || 'none yet'}.`)
  return role.id
}

async function findEvent(user: CalendarUser, id: string, date: string, { bookings = false } = {}) {
  checkDay(date)
  const [day] = await ownDays(user, date, date)
  const task = day.tasks.find(t => t.id === id)
  if (!task) throw new CalendarError(`There is no event with that id on ${date}. Use get_schedule to find it.`)
  if (isBooking(task) && !bookings) throw new CalendarError('A guest booked this time. It can only be changed or cancelled in the Mastery app, so that the guest is told.')
  return task
}

// The saved event as the planner now shows it, with anything it clashes with
async function saved(user: CalendarUser, task: PlannerTask, date: string) {
  const [[day], { roles }] = await Promise.all([ownDays(user, date, date), loadRoles(user.supabase, user.userId)])
  const clashes = overlapping(task, day.tasks)
  return {
    event: describe(task, date, day.completed, roles),
    ...(clashes.length ? { overlaps_with: clashes.map(t => `${t.start}–${t.end} ${t.text}`) } : {}),
  }
}

export async function getSchedule(user: CalendarUser, from?: string, to?: string) {
  const now = localNow(user)
  const first = from ?? now.today
  const last = to ?? first
  checkRange(first, last, 62)
  const [days, { roles }] = await Promise.all([ownDays(user, first, last), loadRoles(user.supabase, user.userId)])
  return {
    now: clock(now),
    days: days.map(d => ({ date: d.day, weekday: weekdayOf(d.day), events: d.tasks.map(t => describe(t, d.day, d.completed, roles)) })),
  }
}

export async function findFreeTime(
  user: CalendarUser,
  { from, to, minutes = 30, earliest = '08:00', latest = '20:00' }: { from?: string; to?: string; minutes?: number; earliest?: string; latest?: string },
) {
  const now = localNow(user)
  const first = from ?? now.today
  const last = to ?? first
  checkRange(first, last, 31)
  const open = parseMinutes(earliest)
  const close = latest === '24:00' ? 1440 : parseMinutes(latest)
  if (close <= open) throw new CalendarError('The latest time must come after the earliest time.')
  // The day before too: an event past midnight still fills the next morning
  const days = await ownDays(user, addDays(first, -1), last)
  return {
    now: clock(now),
    days: days.slice(1).map((d, i) => {
      const overnight = days[i].tasks.filter(endsNextDay).map(t => ({ start: '00:00', end: t.end })).filter(t => t.end !== '00:00')
      // Nothing is free in the past; today starts at the next quarter hour
      const start = d.day < now.today ? close : d.day === now.today ? Math.max(open, Math.ceil(now.minutes / 15) * 15) : open
      const gaps = start < close ? freeGaps([...overnight, ...d.tasks], start, close, minutes) : []
      return { date: d.day, weekday: weekdayOf(d.day), free: gaps.map(g => ({ start: formatMinutes(g.start), end: g.end === 1440 ? '24:00' : formatMinutes(g.end) })) }
    }),
  }
}

export async function addEvent(user: CalendarUser, input: EventInput) {
  checkDay(input.date)
  checkTimes(input.start, input.end)
  let recurring: PlannerRecurrence | undefined
  if (input.repeat) {
    const { unit, interval = 1, weekdays, until } = input.repeat
    if (until) checkDay(until)
    if (until && until < input.date) throw new CalendarError('The repeat ends before the first event.')
    const days = unit === 'week' ? [...new Set(weekdays?.length ? weekdays.map(d => WEEKDAYS.indexOf(d)) : [parseDateKey(input.date).getDay()])].sort() : []
    recurring = { interval, unit, daysOfWeek: days, ...(until ? { until } : {}) }
    if (!occursOn(recurring, input.date, input.date)) throw new CalendarError(`${input.date} is a ${weekdayOf(input.date)}, which is not one of the repeat days. Start on one of them.`)
  }
  const event: PlannerTask = {
    id: crypto.randomUUID(),
    text: input.title,
    start: input.start,
    end: input.end,
    completed: false,
    visibility: 'private',
    owner_id: user.userId,
    ...(input.reminder !== undefined ? { reminder: input.reminder } : {}),
    ...(input.role ? { role_id: await findRole(user, input.role) } : {}),
    ...(recurring ? { recurring, source_day: input.date } : {}),
  }
  const task = withSteps(event, input.date, (input.tasks ?? []).map(newStep))
  await changeDay(user.supabase, user.userId, input.date, row => ({ ...row, tasks: [...row.tasks, task] }))
  return saved(user, task, input.date)
}

// Takes one day out of a repeating series; the rest of the series stays
async function skipOccurrence(user: CalendarUser, task: PlannerTask, date: string) {
  const sourceDay = task.source_day ?? date
  await changeDay(user.supabase, user.userId, sourceDay, row => {
    const stored = row.tasks.find(t => t.id === task.id) ?? task
    return { ...row, tasks: [...row.tasks.filter(t => t.id !== task.id), withException({ ...stored, source_day: sourceDay }, date)] }
  })
}

export async function updateEvent(user: CalendarUser, id: string, date: string, changes: EventChanges) {
  const task = await findEvent(user, id, date)
  const target = changes.new_date ?? date
  checkDay(target)
  // A new start on its own moves the event and keeps its length
  const start = changes.start ?? task.start
  const end = changes.end ?? (changes.start ? formatMinutes((parseMinutes(start) + taskDuration(task)) % 1440) : task.end)
  checkTimes(start, end)

  let next: PlannerTask = {
    ...task,
    completed: false,
    text: changes.title ?? task.text,
    start,
    end,
    ...(changes.reminder !== undefined ? { reminder: changes.reminder } : {}),
    ...(changes.role ? { role_id: await findRole(user, changes.role) } : {}),
  }

  if (task.recurring) {
    // Only this day changes: it becomes an event of its own, as when you edit "this event" in the planner
    next.id = crypto.randomUUID()
    delete next.recurring
    delete next.source_day
    next = carrySteps(next, task, date)
  }
  // The new copy is saved before the old one goes, so a failure in between never loses an event
  if (task.recurring || target !== date) {
    await changeDay(user.supabase, user.userId, target, row => ({
      ...row,
      tasks: [...row.tasks.filter(t => t.id !== next.id), next],
      completed_task_ids: target === date && row.completed_task_ids.includes(id) ? [...row.completed_task_ids.filter(x => x !== id), next.id] : row.completed_task_ids,
    }))
    if (task.recurring) await skipOccurrence(user, task, date)
    else await removeFromDay(user, id, date)
  } else {
    await changeDay(user.supabase, user.userId, date, row => ({ ...row, tasks: row.tasks.map(t => (t.id === id ? next : t)) }))
  }
  return saved(user, next, target)
}

const removeFromDay = (user: CalendarUser, id: string, date: string) =>
  changeDay(user.supabase, user.userId, date, row => ({
    ...row,
    tasks: row.tasks.filter(t => t.id !== id),
    completed_task_ids: row.completed_task_ids.filter(x => x !== id),
  }))

export async function deleteEvent(user: CalendarUser, id: string, date: string) {
  const task = await findEvent(user, id, date)
  if (task.recurring) await skipOccurrence(user, task, date)
  else await removeFromDay(user, id, date)
  return {
    deleted: `${task.start}–${task.end} ${task.text}`,
    date,
    ...(task.recurring ? { note: 'Only this day was removed. To stop the whole series, use the Mastery app.' } : {}),
  }
}

// ---------- the tasks under an event ----------

// Changes the list for one day. A repeating event keeps a list per day, in the row it started on.
async function changeTasks(user: CalendarUser, id: string, date: string, check: (ids: Set<string>) => void, change: StepChange) {
  // Tasks are the user's own notes, so a time booked by a guest can have them too
  const event = await findEvent(user, id, date, { bookings: true })
  check(new Set(stepsOn(event, date).map(s => s.id)))
  const apply = (t: PlannerTask) => withSteps(t, date, change(stepsOn(t, date)))
  const sourceDay = event.recurring ? event.source_day ?? date : date
  await changeDay(user.supabase, user.userId, sourceDay, row => ({
    ...row,
    tasks: row.tasks.some(t => t.id === id)
      ? row.tasks.map(t => (t.id === id ? apply(t) : t))
      : [...row.tasks, apply({ ...event, source_day: sourceDay })], // a series whose first copy was lost
  }))
  const now = await findEvent(user, id, date, { bookings: true })
  return { event: now.text, date, tasks: stepsOn(now, date) }
}

const mustExist = (wanted: string[]) => (ids: Set<string>) => {
  const unknown = wanted.filter(id => !ids.has(id))
  if (unknown.length) throw new CalendarError(`This event has no task with id ${unknown.join(', ')} on that day. Nothing was changed. Use get_schedule to see its tasks.`)
}

export function addTasks(user: CalendarUser, id: string, date: string, texts: string[]) {
  const added = texts.map(newStep)
  return changeTasks(user, id, date, ids => {
    if (ids.size + added.length > MOST_TASKS) throw new CalendarError(`An event can hold ${MOST_TASKS} tasks at most. It has ${ids.size}.`)
  }, steps => added.reduce((list, step) => addStep(step)(list), steps))
}

export const setTasksDone = (user: CalendarUser, id: string, date: string, taskIds: string[], done: boolean) =>
  changeTasks(user, id, date, mustExist(taskIds), steps => taskIds.reduce((list, t) => setStepDone(t, done)(list), steps))

export const deleteTasks = (user: CalendarUser, id: string, date: string, taskIds: string[]) =>
  changeTasks(user, id, date, mustExist(taskIds), steps => taskIds.reduce((list, t) => removeStep(t)(list), steps))
