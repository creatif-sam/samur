import type { SupabaseClient } from '@supabase/supabase-js'
import { changeDay } from './addTask'
import { stepsOn, withSteps } from './steps'
import { endsNextDay, formatMinutes, sortByStart, taskDuration, taskSpan, type PlannerTask } from './tasks'
import { loadDays, type WeekDay } from './week'

// Booking a big rock or a goal into time a role already has that day ("Time with Dad" on
// Sunday, maybe a repeating event): instead of adding a new event, it can take the place
// of that event, or of part of its hours. Only that day changes; a repeating event keeps
// all its other days.

// The role's events that can give their time, day by day: yours, not already a big rock
// session, and not ticked done (a done event stays as it was)
export function roleEventsByDay(days: WeekDay[], userId: string, roleId: string) {
  const byDay: Record<string, PlannerTask[]> = {}
  for (const d of days) {
    byDay[d.day] = sortByStart(d.tasks.filter(t =>
      t.role_id === roleId && (!t.owner_id || t.owner_id === userId) && !t.rock_id && !d.completed.includes(t.id),
    ))
  }
  return byDay
}

// The same for the days from `start` to `end` (the week shown when booking)
export async function roleEventsIn(supabase: SupabaseClient, userId: string, start: string, end: string, roleId: string) {
  return roleEventsByDay(await loadDays(supabase, userId, start, end), userId, roleId)
}

// How a repeating event repeats, in a word the card can show: one weekday, every day, or other
export function repeatKind(event: PlannerTask): { kind: 'weekday'; weekday: number } | { kind: 'daily' } | { kind: 'other' } | null {
  const rule = event.recurring
  if (!rule) return null
  if (rule.unit === 'day' && (rule.interval ?? 1) === 1) return { kind: 'daily' }
  if (rule.unit === 'week' && (rule.interval ?? 1) === 1 && rule.daysOfWeek?.length === 1) return { kind: 'weekday', weekday: rule.daysOfWeek[0] }
  return { kind: 'other' }
}

// Part of an event can be taken when it has at least half an hour, on one day; an overnight
// or very short event can only be replaced whole
export const canTakePart = (event: PlannerTask) => !endsNextDay(event) && taskDuration(event) >= 30

// What is left of the event once [from, to) is taken out of it: nothing, one piece or two
export function leftOver(event: Pick<PlannerTask, 'start' | 'end'>, from: number, to: number) {
  const span = taskSpan(event)
  const pieces: { start: number; end: number }[] = []
  if (from > span.start) pieces.push({ start: span.start, end: Math.min(from, span.end) })
  if (to < span.end) pieces.push({ start: Math.max(to, span.start), end: span.end })
  return pieces.filter(p => p.end > p.start)
}

// Put `booked` (the rock's event) in place of `event` on `day`, or of the part of it that
// `booked` covers. `newId` makes the ids of the pieces the event keeps.
//
// Two rows can change (the day, and the row a repeating event is stored in), with no
// transaction: the day is written first and the event is only then taken off that day, so a
// failure can at worst show both for a moment, never lose the event.
export async function bookInto(
  supabase: SupabaseClient,
  userId: string,
  day: string,
  event: PlannerTask,
  booked: PlannerTask,
  newId: () => string,
) {
  const span = taskSpan(booked)
  const steps = stepsOn(event, day)
  const base: PlannerTask = { ...event, recurring: undefined, source_day: undefined, steps: undefined, steps_by_day: undefined }
  const pieces = leftOver(event, span.start, span.end).map(p => ({ ...base, id: newId(), start: formatMinutes(p.start), end: formatMinutes(p.end % 1440) }))
  // The event's tasks for that day stay with what is left of it, or move to the booking
  const added = pieces.length
    ? [withSteps(pieces[0], day, steps), ...pieces.slice(1), booked]
    : [withSteps(booked, day, steps)]

  // A one-off event lives in the day's own row: one write
  if (!event.recurring) {
    await changeDay(supabase, userId, day, row => ({ ...row, tasks: [...row.tasks.filter(t => t.id !== event.id), ...added] }))
    return
  }

  const sourceDay = event.source_day ?? day
  const skipDay = (tasks: PlannerTask[]) => {
    const stored = tasks.find(t => t.id === event.id) ?? { ...event, source_day: sourceDay }
    const exceptions = Array.from(new Set([...(stored.recurring?.exceptions ?? []), day])).sort()
    return [...tasks.filter(t => t.id !== event.id), { ...stored, recurring: { ...stored.recurring!, exceptions } }]
  }

  // The series starts that day: it is stored in the same row, so one write does it all
  if (sourceDay === day) {
    await changeDay(supabase, userId, day, row => ({ ...row, tasks: [...skipDay(row.tasks), ...added] }))
    return
  }

  await changeDay(supabase, userId, day, row => ({ ...row, tasks: [...row.tasks, ...added] }))
  try {
    await changeDay(supabase, userId, sourceDay, row => ({ ...row, tasks: skipDay(row.tasks) }))
  } catch (err) {
    // Couldn't take the event off that day: undo the booking so nothing is doubled
    const ids = new Set(added.map(t => t.id))
    await changeDay(supabase, userId, day, row => ({ ...row, tasks: row.tasks.filter(t => !ids.has(t.id)) })).catch(() => {})
    throw err
  }
}
