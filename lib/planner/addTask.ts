import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlannerTask } from './tasks'

export interface StoredDay {
  tasks: PlannerTask[]
  completed_task_ids: string[]
  morning: string
  reflection: string
  mood: string
}

// Read-modify-write of one day row: whatever `change` leaves alone is kept
export async function changeDay(supabase: SupabaseClient, userId: string, day: string, change: (row: StoredDay) => StoredDay) {
  const { data, error } = await supabase
    .from('planner_days')
    .select('tasks, completed_task_ids, morning, reflection, mood')
    .eq('user_id', userId)
    .eq('day', day)
    .maybeSingle()
  if (error) throw error

  const next = change({
    tasks: Array.isArray(data?.tasks) ? data.tasks : [],
    completed_task_ids: data?.completed_task_ids ?? [],
    morning: data?.morning ?? '',
    reflection: data?.reflection ?? '',
    mood: data?.mood ?? '',
  })
  const { error: upsertError } = await supabase.from('planner_days').upsert(
    { day, user_id: userId, ...next, visibility: 'private' },
    { onConflict: 'user_id,day' },
  )
  if (upsertError) throw upsertError
}

// Adds a one-off task to a user's day row
export const addTaskToDay = (supabase: SupabaseClient, userId: string, day: string, task: PlannerTask) =>
  changeDay(supabase, userId, day, row => ({ ...row, tasks: [...row.tasks, task] }))
