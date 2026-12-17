import type { SupabaseClient } from '@supabase/supabase-js'
import { toLocalDateKey } from '@/lib/dates'
import { loadGuided, startGuided, PRAY_FIRST_ID } from '@/lib/prayer/session'

// Praying before a meditation (Psalm 119:18, Ephesians 1:16-17). It runs as a guided
// session with one card, so it survives a reload and never overlaps another prayer clock.

export const FIRST_MINUTES = [5, 10, 15]
export const ENOUGH_SECONDS = 5 * 60 // stopping earlier asks you to stay

export const startFirstPrayer = (title: string, minutes: number) =>
  startGuided([{ id: PRAY_FIRST_ID, title, description: null, category: '' }], minutes, Date.now(), toLocalDateKey(new Date()))

// The prayer you were in when the page closed, if any
export function runningFirstPrayer() {
  const g = loadGuided()
  return g?.items[0].id === PRAY_FIRST_ID ? g : null
}

// Has this person finished a prayer today? null when it can't be known (offline, or too slow):
// nobody should be told they haven't prayed on a guess.
export async function prayedToday(supabase: SupabaseClient, userId: string): Promise<boolean | null> {
  const ask = supabase
    .from('prayer_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('completed', true)
    .eq('date', toLocalDateKey(new Date()))
    .limit(1)
    .then(({ data, error }) => (error || !data ? null : data.length > 0), () => null)
  return Promise.race([ask, new Promise<null>(r => setTimeout(() => r(null), 3000))])
}
