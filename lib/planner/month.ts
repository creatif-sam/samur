import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { busyMinutes, freeGaps, taskSpan, type PlannerTask } from '@/lib/planner/tasks'
import { finishedRockIds, hideFinishedRockSessions, loadDays } from '@/lib/planner/week'

// The month view: how full each day is, the free days, and the free hours of one day

export type MonthTasks = Record<string, PlannerTask[]> // by day, YYYY-MM-DD

export function monthBounds(dateKey: string) {
  const d = parseDateKey(dateKey)
  return {
    start: toLocalDateKey(new Date(d.getFullYear(), d.getMonth(), 1)),
    end: toLocalDateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
  }
}

export function daysOfMonth(dateKey: string) {
  const { start, end } = monthBounds(dateKey)
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day)
  return days
}

// The first day of the month before (-1) or after (1)
export function shiftMonth(dateKey: string, by: number) {
  const d = parseDateKey(dateKey)
  return toLocalDateKey(new Date(d.getFullYear(), d.getMonth() + by, 1))
}

// Every day of the month with its events, as the day view shows them
export async function loadMonth(supabase: SupabaseClient, userId: string, dateKey: string, partnerId?: string | null): Promise<MonthTasks> {
  const { start, end } = monthBounds(dateKey)
  const days = await loadDays(supabase, userId, start, end, partnerId)
  const done = await finishedRockIds(supabase, days.flatMap(d => d.tasks.map(t => t.rock_id)))
  return Object.fromEntries(days.map(d => [d.day, hideFinishedRockSessions(d.tasks, done, d.completed)]))
}

// 0 = nothing booked, up to 4 = full. A day is measured against 8 booked hours, or
// against the month's busiest day when that one has more.
export function heatStep(minutes: number, busiest: number) {
  if (minutes <= 0) return 0
  return Math.min(4, Math.floor((minutes / Math.max(busiest, 8 * 60)) * 4) + 1)
}

export interface MonthStats {
  free: number // days with nothing planned
  nextFree: string | null
  busiest: string | null
  busiestMinutes: number // of the whole month, for the shading
  booked: number // minutes in the whole month
}

// Free and busiest days count from today on in the current month, and over the whole month otherwise
export function monthStats(days: string[], tasks: MonthTasks, todayKey: string): MonthStats {
  const minutes = (day: string) => busyMinutes(tasks[day] ?? [])
  const counted = days.includes(todayKey) ? days.filter(d => d >= todayKey) : days
  const free = counted.filter(d => (tasks[d] ?? []).length === 0)
  const busiest = counted.reduce<string | null>((best, d) => (minutes(d) > (best ? minutes(best) : 0) ? d : best), null)
  return {
    free: free.length,
    nextFree: free[0] ?? null,
    busiest,
    busiestMinutes: Math.max(0, ...days.map(minutes)),
    booked: days.reduce((sum, d) => sum + minutes(d), 0),
  }
}

const DAY_START = 6 * 60
const DAY_END = 22 * 60

// Free time of an hour or more between 06:00 and 22:00: from now on today, none once the day is past
export function openHours(tasks: PlannerTask[], dateKey: string, now = new Date()) {
  const todayKey = toLocalDateKey(now)
  if (dateKey < todayKey) return []
  const quarter = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15
  const from = dateKey === todayKey ? Math.max(DAY_START, quarter) : DAY_START
  return from < DAY_END ? freeGaps(tasks, from, DAY_END, 60) : []
}

// The stretch of the day the bar shows: 06:00 to 22:00, wider only when an event falls
// outside it. Each one splits into four equal whole hours, for the labels under the bar.
const BAR_WINDOWS = [[6, 22], [4, 24], [2, 22], [0, 24]].map(([from, to]) => ({ from: from * 60, to: to * 60 }))

export function dayBar(tasks: PlannerTask[]) {
  const spans = tasks.map(task => {
    const { start, end } = taskSpan(task)
    return { task, start, end: Math.min(end, 1440) }
  })
  const bar = BAR_WINDOWS.find(w => spans.every(s => s.start >= w.from && s.end <= w.to)) ?? BAR_WINDOWS[3]
  const size = bar.to - bar.from
  return {
    hours: [0, 1, 2, 3, 4].map(i => bar.from + (size / 4) * i),
    blocks: spans.map(s => ({ task: s.task, left: ((s.start - bar.from) / size) * 100, width: ((s.end - s.start) / size) * 100 })),
  }
}
