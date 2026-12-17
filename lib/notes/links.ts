import type { SupabaseClient } from '@supabase/supabase-js'
import { sortGoals } from '@/lib/goals'

// A note can be about one of your goals or one of your roles; it then shows there in Compass.

export interface NoteLink {
  kind: 'goal' | 'role'
  id: string
  name: string
  emoji: string | null
}

export interface LinkedNote {
  id: string
  title: string
  preview: string | null
  updated_at: string | null
  created_at: string
}

export async function loadLinkChoices(supabase: SupabaseClient): Promise<NoteLink[]> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const [roles, goals] = await Promise.all([
    supabase.from('roles').select('id, name, emoji, sort_order').eq('owner_id', user.id).eq('is_archived', false).order('sort_order'),
    supabase.from('goals').select('*').eq('owner_id', user.id).neq('status', 'done'),
  ])
  if (goals.error) throw goals.error
  return [
    ...(roles.data ?? []).map(r => ({ kind: 'role' as const, id: r.id, name: r.name, emoji: r.emoji })),
    ...sortGoals(goals.data ?? []).map(g => ({ kind: 'goal' as const, id: g.id, name: g.title, emoji: null })),
  ]
}

export async function loadNoteLink(supabase: SupabaseClient, page: { goal_id?: string | null; role_id?: string | null }): Promise<NoteLink | null> {
  if (page.goal_id) {
    const { data } = await supabase.from('goals').select('id, title').eq('id', page.goal_id).maybeSingle()
    return data ? { kind: 'goal', id: data.id, name: data.title, emoji: null } : null
  }
  if (page.role_id) {
    const { data } = await supabase.from('roles').select('id, name, emoji').eq('id', page.role_id).maybeSingle()
    return data ? { kind: 'role', id: data.id, name: data.name, emoji: data.emoji } : null
  }
  return null
}

const columns = (link: { kind: 'goal' | 'role'; id: string } | null) => ({
  goal_id: link?.kind === 'goal' ? link.id : null,
  role_id: link?.kind === 'role' ? link.id : null,
})

export async function setNoteLink(supabase: SupabaseClient, pageId: string, link: NoteLink | null) {
  const { data, error } = await supabase.from('pages').update(columns(link)).eq('id', pageId).select('id')
  if (error) throw error
  if (!data.length) throw new Error('not saved')
}

// The notes about a goal or role, or null before the notes trash and links migration is run
export async function loadLinkedNotes(supabase: SupabaseClient, kind: 'goal' | 'role', id: string): Promise<LinkedNote[] | null> {
  const { data, error } = await supabase
    .from('pages')
    .select('id, title, preview, updated_at, created_at')
    .eq(kind === 'goal' ? 'goal_id' : 'role_id', id)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(50)
  return error ? null : ((data ?? []) as LinkedNote[])
}
