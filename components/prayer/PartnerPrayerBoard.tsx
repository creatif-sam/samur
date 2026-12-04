'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/components/meditations/PartnerMeditationBoard'
import { intersect, streakFrom, toISO } from '@/lib/prayer/streak'
import { loadSessions } from '@/lib/prayer/sessionDays'

type Person = {
  name: string
  avatar: string | null
  streak: number
  minutesToday: number
}

type BoardData = {
  me: Person
  partner: Person
  togetherStreak: number
}

export default function PartnerPrayerBoard({ refreshKey }: { refreshKey?: number }) {
  const { tr } = useTranslation()
  const [data, setData] = useState<BoardData | null>(null)

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return

      const { data: me } = await supabase
        .from('profiles')
        .select('id, name, avatar_url, partner_id')
        .eq('id', auth.user.id)
        .single()
      if (!me?.partner_id) return

      const since = new Date()
      since.setDate(since.getDate() - 365)

      // Every session of the year, read page by page (one request stops at 1,000 rows,
      // which used to drop the newest days and hide today's prayer and the streak)
      const [{ data: partner }, sessions] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, name, avatar_url')
          .eq('id', me.partner_id)
          .maybeSingle(),
        loadSessions(supabase, [me.id, me.partner_id], toISO(since)).catch(err => {
          console.error('Failed to load prayer sessions', err)
          return null
        }),
      ])
      if (!partner || !sessions) return

      const today = toISO(new Date())
      const daysByUser = new Map<string, Set<string>>([
        [me.id, new Set()],
        [partner.id, new Set()],
      ])
      const minutesToday = new Map<string, number>()

      sessions.forEach(s => {
        daysByUser.get(s.user_id)?.add(s.date)
        if (s.date === today) {
          minutesToday.set(
            s.user_id,
            (minutesToday.get(s.user_id) ?? 0) + Math.round((s.duration_seconds ?? 0) / 60)
          )
        }
      })

      const myDays = daysByUser.get(me.id)!
      const partnerDays = daysByUser.get(partner.id)!
      const bothDays = intersect(myDays, partnerDays)

      setData({
        me: {
          name: me.name ?? 'You',
          avatar: me.avatar_url,
          streak: streakFrom(myDays),
          minutesToday: minutesToday.get(me.id) ?? 0,
        },
        partner: {
          name: partner.name ?? 'Partner',
          avatar: partner.avatar_url,
          streak: streakFrom(partnerDays),
          minutesToday: minutesToday.get(partner.id) ?? 0,
        },
        togetherStreak: streakFrom(bothDays),
      })
    }
    void load()
    // Coming back to the app (e.g. the next morning) shows today's numbers, not last night's
    const onVisible = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshKey])

  if (!data) return null

  return (
    <div className="rounded-2xl border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Users className="w-4 h-4 text-muted-foreground" />
        <h3 className="text-sm font-medium text-muted-foreground">{tr('Partnership Prayer Streaks')}</h3>
        <HelpTip topic="prayer.partnerStreaks" align="left" className="-my-1" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <PersonCard person={data.me} isMe />
        <PersonCard person={data.partner} isMe={false} />
      </div>

      <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-violet-600/10 to-amber-500/10 px-3 py-2.5">
        <span className="text-xs font-semibold text-muted-foreground">{tr('🙏 Prayed together')}</span>
        <span className="text-sm font-bold">
          {tr('{togetherStreak} {value} in a row', { togetherStreak: data.togetherStreak, value: data.togetherStreak === 1 ? tr('day') : tr('days') })}
        </span>
      </div>
    </div>
  )
}

function PersonCard({ person, isMe }: { person: Person; isMe: boolean }) {
  const { tr } = useTranslation()
  const prayedToday = person.minutesToday > 0

  return (
    <div className="rounded-xl border bg-background/50 p-3 space-y-2.5">
      <div className="flex items-center gap-2">
        <Avatar name={person.name} avatar={person.avatar} />
        <div className="flex flex-col min-w-0 flex-1">
          <h3 className="font-semibold text-sm truncate">{tr(person.name)}</h3>
          {isMe && <span className="text-[10px] text-muted-foreground uppercase font-bold">{tr('You')}</span>}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {person.streak >= 3 ? (
          <motion.span
            animate={{ scale: [1, 1.3, 1] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
            className="text-lg"
          >
            🔥
          </motion.span>
        ) : (
          <span className="text-lg">{person.streak > 0 ? '🔥' : '💤'}</span>
        )}
        <div className="flex flex-col">
          <span className="text-sm font-bold">{tr('{streak} days', { streak: person.streak })}</span>
          <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">{tr('Current Streak')}</span>
        </div>
      </div>

      <div
        className={`h-2 rounded-full transition-colors ${
          prayedToday ? 'bg-amber-400 shadow-sm shadow-amber-400/50' : 'bg-muted'
        }`}
      />
      <p className="text-[10px] text-muted-foreground font-medium">
        {prayedToday ? tr('Prayed today · {minutesToday} min', { minutesToday: person.minutesToday }) : tr('Not yet today')}
      </p>
    </div>
  )
}
