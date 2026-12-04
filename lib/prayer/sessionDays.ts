import type { SupabaseClient } from '@supabase/supabase-js'

// Completed prayer sessions for one or more people since `since` (YYYY-MM-DD), newest first.
// Supabase returns at most 1,000 rows per request, so this reads page by page: a single
// request over a year of sessions for two people can silently drop the newest days,
// and then today's prayer and the streak go missing.
export type SessionRow = { user_id: string; date: string; duration_seconds: number | null }

const PAGE = 1000
const MAX_PAGES = 20

export async function loadSessions(supabase: SupabaseClient, userIds: string[], since: string, until?: string): Promise<SessionRow[]> {
  const out: SessionRow[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    let q = supabase
      .from('prayer_sessions')
      .select('user_id, date, duration_seconds')
      .in('user_id', userIds)
      .eq('completed', true)
      .gte('date', since)
    if (until) q = q.lte('date', until)
    const { data, error } = await q
      .order('date', { ascending: false })
      .order('id', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) throw error
    out.push(...((data ?? []) as SessionRow[]))
    if (!data || data.length < PAGE) break
  }
  return out
}
