import type { SupabaseClient } from '@supabase/supabase-js'
import { READING_COLUMNS, type Reading } from '@/lib/read/reading'
import { ensureBookSection, ensureReadingLogsNotebook } from '@/lib/read/journalSync'

// The Library Feed: "Our shelf" (the books you and your partner read together) and the
// notes you both take while reading them. A book is on the shelf when either of you marks
// it shared; the other's copy of the same book (same title) shows their progress too.
// Only shared books feed the notes, so private reading stays private.

export type Who = 'me' | 'partner'
export type ReadingRow = Reading & { user_id: string }

export interface ShelfBook {
  key: string                 // the title, folded, to pair your copy with your partner's
  title: string
  author: string | null
  mine: ReadingRow | null
  theirs: ReadingRow | null
}

export interface LogRow {
  id: string | number
  reading_id: string
  user_id: string
  reading_date: string
  pages_read: number | null
  note: string | null
  created_at?: string | null
}

export interface FeedNote {
  id: string                  // the reading session's id
  who: Who
  bookKey: string
  bookTitle: string
  note: string
  date: string                // YYYY-MM-DD
  sortAt: string
  page: number | null         // the page reached by the end of that session
  likes: number
  likedByMe: boolean
}

export const bookKey = (title: string) => title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
export const progress = (r: Pick<Reading, 'total_pages' | 'pages_remaining'> | null) =>
  r && r.total_pages > 0 ? Math.max(0, Math.min(1, (r.total_pages - r.pages_remaining) / r.total_pages)) : 0

// The shared books, with your copy and your partner's side by side
export function buildShelf(mine: ReadingRow[], theirs: ReadingRow[]): ShelfBook[] {
  const map = new Map<string, ShelfBook>()
  const get = (r: ReadingRow) => {
    const key = bookKey(r.title)
    let b = map.get(key)
    if (!b) { b = { key, title: r.title, author: r.author ?? null, mine: null, theirs: null }; map.set(key, b) }
    return b
  }
  for (const r of theirs) if (r.visibility === 'shared') get(r).theirs = r
  for (const r of mine) {
    const key = bookKey(r.title)
    if (r.visibility === 'shared' || map.has(key)) {
      const b = get(r)
      // Several copies of one title: the one you're furthest into
      if (!b.mine || progress(r) > progress(b.mine)) b.mine = r
    }
  }
  // Books someone is reading now first, then the rest by title
  const active = (b: ShelfBook) => [b.mine, b.theirs].some(r => r && r.status === 'reading')
  return [...map.values()].sort((a, b) => Number(active(b)) - Number(active(a)) || a.title.localeCompare(b.title))
}

// The page someone had reached after a session: their current page minus what they read after it
export function pagesReached(reading: Pick<Reading, 'total_pages' | 'pages_remaining'>, logs: Pick<LogRow, 'id' | 'pages_read' | 'reading_date' | 'created_at'>[]) {
  const current = reading.total_pages - reading.pages_remaining
  const ordered = [...logs].sort((a, b) => (b.reading_date + (b.created_at ?? '')).localeCompare(a.reading_date + (a.created_at ?? '')))
  const out = new Map<string, number | null>()
  let page = current
  for (const l of ordered) {
    out.set(String(l.id), page > 0 ? page : null)
    page -= l.pages_read ?? 0
  }
  return out
}

export function buildFeed(
  shelf: ShelfBook[],
  logs: LogRow[],
  likes: { log_id: string; user_id: string }[],
  userId: string,
): FeedNote[] {
  const byReading = new Map<string, { book: ShelfBook; reading: ReadingRow; who: Who }>()
  for (const b of shelf) {
    if (b.mine) byReading.set(b.mine.id, { book: b, reading: b.mine, who: 'me' })
    if (b.theirs) byReading.set(b.theirs.id, { book: b, reading: b.theirs, who: 'partner' })
  }
  const likeCount = new Map<string, number>()
  const mineLiked = new Set<string>()
  for (const l of likes) {
    likeCount.set(l.log_id, (likeCount.get(l.log_id) ?? 0) + 1)
    if (l.user_id === userId) mineLiked.add(l.log_id)
  }
  const pages = new Map<string, number | null>()
  for (const [id, { reading }] of byReading) {
    for (const [logId, page] of pagesReached(reading, logs.filter(l => l.reading_id === id))) pages.set(logId, page)
  }
  return logs
    .filter(l => byReading.has(l.reading_id) && (l.note ?? '').trim())
    .map(l => {
      const { book, who } = byReading.get(l.reading_id)!
      const id = String(l.id)
      return {
        id, who, bookKey: book.key, bookTitle: book.title, note: l.note!.trim(), date: l.reading_date,
        sortAt: `${l.reading_date}T${(l.created_at ?? '').slice(11) || '00:00:00'}`,
        page: pages.get(id) ?? null, likes: likeCount.get(id) ?? 0, likedByMe: mineLiked.has(id),
      }
    })
    .sort((a, b) => b.sortAt.localeCompare(a.sortAt))
}

// The most liked note of the last 7 days (none when nothing was liked)
export function highlightOfWeek(notes: FeedNote[], today: string) {
  const d = new Date(`${today}T00:00:00`)
  d.setDate(d.getDate() - 6)
  const since = d.toISOString().slice(0, 10)
  return notes.filter(n => n.date >= since && n.likes > 0).sort((a, b) => b.likes - a.likes || b.sortAt.localeCompare(a.sortAt))[0] ?? null
}

// ── Loading and saving ──

const missing = (msg?: string) => !!msg && /schema cache|does not exist|could not find the table/i.test(msg)

export interface FeedData {
  partner: { id: string; name: string | null } | null
  mine: ReadingRow[]
  theirs: ReadingRow[]
  shelf: ShelfBook[]
  notes: FeedNote[]
  likesReady: boolean
}

export async function loadFeed(supabase: SupabaseClient, userId: string): Promise<FeedData> {
  const { data: me } = await supabase.from('profiles').select('partner_id').eq('id', userId).maybeSingle()
  const partnerId = (me?.partner_id as string | null) ?? null
  const [mineRes, theirsRes, partnerRes] = await Promise.all([
    supabase.from('readings').select(`${READING_COLUMNS}, user_id`).eq('user_id', userId),
    partnerId ? supabase.from('readings').select(`${READING_COLUMNS}, user_id`).eq('user_id', partnerId).eq('visibility', 'shared') : Promise.resolve({ data: [], error: null }),
    partnerId ? supabase.from('profiles').select('id, name').eq('id', partnerId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  if (mineRes.error) throw mineRes.error
  const mine = (mineRes.data ?? []) as ReadingRow[]
  const theirs = ((theirsRes.data ?? []) as ReadingRow[])
  const shelf = buildShelf(mine, theirs)
  const ids = shelf.flatMap(b => [b.mine?.id, b.theirs?.id]).filter((x): x is string => !!x)

  let logs: LogRow[] = []
  if (ids.length) {
    const { data, error } = await supabase.from('reading_logs').select('*').in('reading_id', ids).order('reading_date', { ascending: false }).limit(1000)
    if (error) throw error
    logs = (data ?? []) as LogRow[]
  }
  let likes: { log_id: string; user_id: string }[] = []
  let likesReady = true
  if (logs.length) {
    const { data, error } = await supabase.from('book_note_likes').select('log_id, user_id').in('log_id', logs.map(l => String(l.id)))
    // Before the Feed update there is no likes table: notes show, likes are off
    if (error) {
      likesReady = false
      if (!missing(error.message)) console.error('Failed to load likes', error)
    } else likes = (data ?? []) as { log_id: string; user_id: string }[]
  }
  return {
    partner: partnerId ? { id: partnerId, name: (partnerRes.data as { name?: string } | null)?.name ?? null } : null,
    mine, theirs, shelf, notes: buildFeed(shelf, logs, likes, userId), likesReady,
  }
}

export async function setLike(supabase: SupabaseClient, logId: string, like: boolean) {
  const { error } = like
    ? await supabase.from('book_note_likes').insert({ log_id: logId })
    : await supabase.from('book_note_likes').delete().eq('log_id', logId).eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '')
  if (error) throw error
}

// Put one of your books on the shared shelf
export async function shareBook(supabase: SupabaseClient, readingId: string) {
  const { error } = await supabase.from('readings').update({ visibility: 'shared' }).eq('id', readingId)
  if (error) throw error
}

// Start reading a book your partner shared: your own copy, shared, from page 1
export async function joinBook(supabase: SupabaseClient, userId: string, book: ReadingRow) {
  const { error } = await supabase.from('readings').insert({
    user_id: userId,
    title: book.title,
    author: book.author ?? null,
    source: book.source ?? null,
    category: book.category,
    visibility: 'shared',
    status: 'to_read',
    total_pages: book.total_pages,
    pages_remaining: book.total_pages,
  })
  if (error) throw error
  try {
    await ensureBookSection(supabase, await ensureReadingLogsNotebook(supabase, userId), book.title)
  } catch { /* the notes section is made on the first log otherwise */ }
}
