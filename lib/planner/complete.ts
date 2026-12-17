import type { SupabaseClient } from '@supabase/supabase-js'
import { queueDay, queuedDay } from './offline'
import type { PlannerTask } from './tasks'
import { loadWeek, rockProgress, rockShouldBeDone } from './week'

// Tick or untick an event from outside the planner (Home), keeping the rest of the day as it is.
// Returns the text of a big rock this tick has just finished, if any.
export async function setEventDone(supabase: SupabaseClient, userId: string, day: string, task: PlannerTask, done: boolean): Promise<string | null> {
  const change = (ids: string[]) => (done ? [...ids.filter(id => id !== task.id), task.id] : ids.filter(id => id !== task.id))
  const { data: row, error } = await supabase.from('planner_days').select('completed_task_ids').eq('user_id', userId).eq('day', day).maybeSingle()
  if (error) throw error
  const before: string[] = row?.completed_task_ids ?? []
  const after = change(before)
  const saved = row
    ? await supabase.from('planner_days').update({ completed_task_ids: after }).eq('user_id', userId).eq('day', day)
    : await supabase.from('planner_days').insert({ user_id: userId, day, tasks: [], completed_task_ids: after, visibility: 'private' })
  if (saved.error) throw saved.error

  // A day saved offline is written later as a whole: it must carry this tick too
  const queued = queuedDay(userId, day)
  if (queued) queueDay({ ...queued, completed_task_ids: change(queued.completed_task_ids) })

  if (!task.rock_id) return null
  try {
    return await syncRock(supabase, userId, day, task.rock_id, before, after)
  } catch {
    return null // the tick itself is saved
  }
}

// Same rule as the planner: enough sessions ticked and the rock is done; unticking one reopens
// it, but only when the sessions had finished it.
async function syncRock(supabase: SupabaseClient, userId: string, day: string, rockId: string, before: string[], after: string[]) {
  const { data: rock } = await supabase.from('weekly_rocks').select('*').eq('id', rockId).eq('owner_id', userId).maybeSingle()
  if (!rock) return null
  const week = await loadWeek(supabase, userId, rock.week_start)
  const reached = (ids: string[]) => rockShouldBeDone(rock, rockProgress(week.map(d => (d.day === day ? { ...d, completed: ids } : d)), userId))
  const now = reached(after)
  if (now === !!rock.done || (!now && !reached(before))) return null
  const { error } = await supabase.from('weekly_rocks').update({ done: now, done_at: now ? new Date().toISOString() : null }).eq('id', rockId).eq('owner_id', userId)
  return now && !error ? (rock.text as string) : null
}
