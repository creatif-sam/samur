import type { SupabaseClient } from '@supabase/supabase-js'
import { loadWeek, rockProgress, rockTarget, type RockProgress } from '@/lib/planner/week'
import { loadRocks, weekStart } from '@/lib/roles'

// What Home borrows from Compass, Prayer and Library: this week's big rocks, one request to
// pray for and the book you are reading

export interface HomeRock {
  id: string
  text: string
  done: boolean
  role: string // the role it serves
  target: number // sessions it needs this week
  sessions: number // sessions ticked so far
}

// The rocks Compass shows for this week, open ones first. Rocks of archived roles stay out.
export async function loadHomeRocks(supabase: SupabaseClient, userId: string, today: string): Promise<HomeRock[]> {
  const week = weekStart(today)
  const rocks = await loadRocks(supabase, userId, week)
  if (rocks.length === 0) return []
  const [{ data: roles, error }, progress] = await Promise.all([
    supabase.from('roles').select('id, name').eq('owner_id', userId).eq('is_archived', false),
    // Only rocks with several sessions show a count, and they are shown without it if it can't be read
    rocks.some(r => rockTarget(r) > 1)
      ? loadWeek(supabase, userId, week).then(days => rockProgress(days, userId)).catch((): RockProgress => ({}))
      : ({} as RockProgress),
  ])
  if (error) throw error
  const names = new Map((roles ?? []).map((r: { id: string; name: string }) => [r.id, r.name]))
  return rocks
    .filter(r => r.role_id === null || names.has(r.role_id))
    .map(r => ({
      id: r.id,
      text: r.text,
      done: r.done,
      role: r.role_id === null ? 'Sharpen the saw' : names.get(r.role_id)!,
      target: rockTarget(r),
      sessions: Math.min(progress[r.id]?.done ?? 0, rockTarget(r)),
    }))
    .sort((a, b) => Number(a.done) - Number(b.done))
}

export async function saveRockDone(supabase: SupabaseClient, userId: string, id: string, done: boolean) {
  const { data, error } = await supabase.from('weekly_rocks').update({ done, done_at: done ? new Date().toISOString() : null }).eq('id', id).eq('owner_id', userId).select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Big rock not found')
}

export interface HomePrayer { title: string; thanks: boolean }

// Your open requests take turns, one a day
export async function loadHomePrayer(supabase: SupabaseClient, userId: string, today: string): Promise<HomePrayer | null> {
  const { data, error } = await supabase.from('prayer_requests').select('title, category, created_at').eq('user_id', userId).in('status', ['active', 'ongoing'])
  if (error) throw error
  const open = ((data ?? []) as { title: string; category: string; created_at: string }[])
    .filter(r => r.title?.trim())
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  if (open.length === 0) return null
  const day = Date.parse(today) / 86_400_000 // a date on its own is read as UTC, so a whole number
  const turn = open[day % open.length]
  return { title: turn.title.trim(), thanks: turn.category === 'thanksgiving' }
}

export interface HomeBook { title: string; page: number; total: number }

// The book you are reading; the latest one added when there are several
export async function loadHomeBook(supabase: SupabaseClient, userId: string): Promise<HomeBook | null> {
  const { data, error } = await supabase.from('readings').select('title, total_pages, pages_remaining').eq('user_id', userId).eq('status', 'reading').gt('pages_remaining', 0).order('created_at', { ascending: false }).limit(1)
  if (error) throw error
  const book = data?.[0]
  return book ? { title: book.title, page: book.total_pages - book.pages_remaining, total: book.total_pages } : null
}
