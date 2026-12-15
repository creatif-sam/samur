import type { SupabaseClient } from '@supabase/supabase-js'
import type { Goal } from '@/lib/types'
import { progressForStatus } from '@/lib/goals'

const WITH_LINKS = '*, visions(*), goal_categories(*)'

// Saves a goal's progress and status, and tells the partner when a shared goal starts or finishes.
// Returns the updated goal, or null when it couldn't be saved.
export async function saveGoalProgress(supabase: SupabaseClient, goal: Goal, progress: number, status: Goal['status']): Promise<Goal | null> {
  const { data, error } = await supabase.from('goals').update({ progress, status }).eq('id', goal.id).select(WITH_LINKS).single()
  if (error || !data) return null
  if (status !== goal.status) void notifyPartner(supabase, goal, status)
  return data as Goal
}

// Changing the status keeps real progress: milestones decide it when there are any
export async function changeGoalStatus(supabase: SupabaseClient, goal: Goal, status: Goal['status']): Promise<Goal | null> {
  const { data } = status === 'done' ? { data: [] } : await supabase.from('goal_milestones').select('is_done').eq('goal_id', goal.id)
  return saveGoalProgress(supabase, goal, progressForStatus(goal.progress ?? 0, status, data ?? []), status)
}

async function notifyPartner(supabase: SupabaseClient, goal: Goal, status: Goal['status']) {
  if (status !== 'done' && status !== 'doing') return
  if (goal.visibility !== 'shared' || !goal.partner_id) return
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const target = user.id === goal.owner_id ? goal.partner_id : goal.owner_id
  if (!target || target === user.id) return

  const { data: profile } = await supabase.from('profiles').select('name').eq('id', user.id).maybeSingle()
  const who = profile?.name || 'Your partner'
  fetch('/api/notifications/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUserId: target,
      type: 'goal_progress',
      title: 'Partner Goal Progress',
      body: status === 'done' ? `${who} completed: ${goal.title}! 🎯` : `${who} is working on: ${goal.title}`,
      url: `/protected/goals/${goal.id}`,
    }),
  }).catch(err => console.error('Failed to send partner notification:', err))
}
