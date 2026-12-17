import type { SupabaseClient } from '@supabase/supabase-js'

// Deleted notes, sections and notebooks. The database copies them here on its own when they are
// deleted (see the notes trash migration) and removes them for good after 30 days.

export const TRASH_DAYS = 30
const DAY = 86_400_000

export interface TrashItem {
  id: string
  kind: 'page' | 'section' | 'notebook'
  item_id: string
  title: string
  place: string
  preview: string
  note_count: number
  deleted_at: string
}

const missing = (msg?: string) => !!msg && /schema cache|does not exist|could not find the (table|function)/i.test(msg)

// False until the notes trash migration is run: deleting is then final after the undo
export async function trashReady(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from('note_trash').select('id').limit(1)
  return !error
}

export async function loadTrash(supabase: SupabaseClient): Promise<TrashItem[]> {
  const { data, error } = await supabase
    .from('note_trash')
    .select('id, kind, item_id, title, place, preview, note_count, deleted_at')
    .gte('deleted_at', new Date(Date.now() - TRASH_DAYS * DAY).toISOString())
    .order('deleted_at', { ascending: false })
    .limit(200)
  if (error) {
    if (missing(error.message)) return []
    throw error
  }
  return (data ?? []) as TrashItem[]
}

// Puts a note, section or notebook back, by the id it had. False: it is not in the Trash.
export async function restoreNote(supabase: SupabaseClient, itemId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('restore_note', { p_item: itemId })
  if (error) throw error
  return !!data
}

export async function deleteForGood(supabase: SupabaseClient, ids: string[]) {
  const { error } = await supabase.from('note_trash').delete().in('id', ids)
  if (error) throw error
}

export const daysLeft = (item: Pick<TrashItem, 'deleted_at'>, now = Date.now()) =>
  Math.max(1, Math.ceil(TRASH_DAYS - (now - new Date(item.deleted_at).getTime()) / DAY))
