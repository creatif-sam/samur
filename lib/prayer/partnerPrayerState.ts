import { loadSessions } from '@/lib/prayer/sessionDays'
import type { SupabaseClient } from '@supabase/supabase-js'
import { intersect, shiftISO, streakEndingOn, streakFrom } from '@/lib/prayer/streak'

export type PartnerPrayerState = {
  meName: string
  partnerId: string
  partnerName: string
  iPrayedToday: boolean
  partnerPrayedToday: boolean
  // Together streak counted up to yesterday: what's at stake today
  togetherStreakBeforeToday: number
  // Together streak including today (equals the above + 1 once both prayed)
  togetherStreak: number
}

// Needs a service-role client: it reads the partner's sessions and profile.
export async function getPartnerPrayerState(
  supabase: SupabaseClient,
  userId: string,
  today: string
): Promise<PartnerPrayerState | null> {
  const { data: me } = await supabase
    .from('profiles')
    .select('id, name, partner_id')
    .eq('id', userId)
    .maybeSingle()
  if (!me?.partner_id) return null

  const { data: partner } = await supabase
    .from('profiles')
    .select('id, name')
    .eq('id', me.partner_id)
    .maybeSingle()
  if (!partner) return null

  // Read page by page, newest first: one request stops at 1,000 rows
  const loadDays = async (id: string) => {
    const rows = await loadSessions(supabase, [id], shiftISO(today, -365), today)
    return new Set(rows.map(s => s.date))
  }

  const [myDays, partnerDays] = await Promise.all([loadDays(me.id), loadDays(partner.id)])
  const bothDays = intersect(myDays, partnerDays)

  return {
    meName: me.name ?? 'Your partner',
    partnerId: partner.id,
    partnerName: partner.name ?? 'Your partner',
    iPrayedToday: myDays.has(today),
    partnerPrayedToday: partnerDays.has(today),
    togetherStreakBeforeToday: streakEndingOn(bothDays, shiftISO(today, -1)),
    togetherStreak: streakFrom(bothDays, today),
  }
}

export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
