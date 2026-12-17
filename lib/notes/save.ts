import type { SupabaseClient } from '@supabase/supabase-js'
import type { Page } from '@/components/note/types'
import { fetchPage } from '@/lib/notes/data'

// Saving a note without overwriting what was written on another device: the save only goes
// through if the note is still the one this device started from.

export type NoteText = { title: string; content: string }
// What the database had when this device last read or saved the note. updated_at is kept
// exactly as the database wrote it (a Date would drop its last digits).
export type NoteBase = NoteText & { updated_at?: string | null }

export type SaveResult =
  | { status: 'saved'; updated_at: string | null }
  | { status: 'conflict'; server: Page | null } // null: the note was deleted elsewhere
  | { status: 'error'; message: string }

const text = (content: unknown) => (typeof content === 'string' ? content : content ? JSON.stringify(content) : '')

export const sameNote = (a: { title?: string | null; content?: unknown }, b: { title?: string | null; content?: unknown }) =>
  (a.title ?? '') === (b.title ?? '') && text(a.content) === text(b.content)

// Whether version `a` of a note is later than version `b`. Offline, an old copy can be read back:
// it must never replace what this device already has.
export function isNewer(a: string | null | undefined, b: string | null | undefined) {
  if (!a) return false
  if (!b) return true
  const gap = new Date(a).getTime() - new Date(b).getTime()
  return gap !== 0 ? gap > 0 : a > b
}

// `tried` is the last text sent whose answer never came back: finding it there is not a conflict
export async function saveNote(supabase: SupabaseClient, id: string, next: NoteText, base: NoteBase, tried?: NoteText | null): Promise<SaveResult> {
  let at = base.updated_at
  for (let attempt = 0; attempt < 3; attempt++) {
    if (at !== undefined) {
      const write = supabase.from('pages').update({ ...next, updated_at: new Date().toISOString() }).eq('id', id)
      const { data, error } = await (at === null ? write.is('updated_at', null) : write.eq('updated_at', at)).select('updated_at')
      if (error) return { status: 'error', message: error.message }
      if (data.length) return { status: 'saved', updated_at: data[0].updated_at }
    }
    // Nothing saved: the note is no longer the one we started from. Look at what is there now.
    let server: Page | null
    try {
      server = await fetchPage(supabase, id)
    } catch (err) {
      return { status: 'error', message: err instanceof Error ? err.message : String((err as { message?: string })?.message ?? '') }
    }
    if (!server) return { status: 'conflict', server: null }
    if (sameNote(server, next)) return { status: 'saved', updated_at: server.updated_at }
    // Only pinned, moved or shared, or our own earlier save: carry on from there
    if (!sameNote(server, base) && !(tried && sameNote(server, tried))) return { status: 'conflict', server }
    at = server.updated_at
  }
  return { status: 'error', message: '' }
}
