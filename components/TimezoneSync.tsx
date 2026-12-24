'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { useEffect, useState } from 'react'
import { Clock, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { CLOCK_NOTICE_KEY, clockIsOff, describeSkew, measureSkew } from '@/lib/clockCheck'

// Keeps the user's IANA time zone in their auth metadata so server-side
// reminders (task reminders, morning planner) run on their local clock, their
// app language so those reminders are written in it, and their currency so connected
// apps (Claude) write money amounts with it: they can't read the profile's settings.
// First it checks this device's clock against the server: a phone with a wrong
// time zone (and a hand-set clock) must not overwrite the zone the other devices
// sent, and gets a notice explaining how to fix it.
export default function TimezoneSync() {
  const { tr } = useTranslation()
  const [skewMs, setSkewMs] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let skew: number | null = null
      try {
        const sentAt = Date.now()
        const res = await fetch(`/api/version?clock=${sentAt}`, { cache: 'no-store' })
        const receivedAt = Date.now()
        const body = await res.json()
        if (typeof body?.now === 'number') skew = measureSkew(sentAt, receivedAt, body.now)
      } catch {}
      if (cancelled) return

      if (skew !== null && clockIsOff(skew)) {
        let hiddenUntil = 0
        try { hiddenUntil = Number(localStorage.getItem(CLOCK_NOTICE_KEY)) || 0 } catch {}
        if (Date.now() > hiddenUntil) setSkewMs(skew)
        // don't send this device's time zone to the server (checked again below)
      }
      const supabase = createClient()
      const { data } = await supabase.auth.getUser()
      if (!data.user) return
      // The app's language, so reminders from the server come in it too
      let language = 'en'
      try { language = localStorage.getItem('app_language') === 'fr' ? 'fr' : 'en' } catch {}
      if (data.user.user_metadata?.language !== language) await supabase.auth.updateUser({ data: { language } })
      const { data: pref } = await supabase.from('user_preferences').select('currency').eq('user_id', data.user.id).maybeSingle()
      if (pref?.currency && data.user.user_metadata?.currency !== pref.currency) await supabase.auth.updateUser({ data: { currency: pref.currency } })
      if (skew !== null && clockIsOff(skew)) return
      // Offline (no check possible) still syncs, as before
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (timeZone && data.user.user_metadata?.timezone !== timeZone) {
        await supabase.auth.updateUser({ data: { timezone: timeZone } })
      }
    })()
    return () => { cancelled = true }
  }, [])

  if (skewMs === null) return null

  const hide = () => {
    try { localStorage.setItem(CLOCK_NOTICE_KEY, String(Date.now() + 24 * 3_600_000)) } catch {}
    setSkewMs(null)
  }

  return (
    <div
      role="alert"
      className="fixed inset-x-3 z-[95] mx-auto max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 shadow-xl dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50"
      style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
    >
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-bold">{tr('This phone\'s clock is {describeSkew}', { describeSkew: describeSkew(skewMs) })}</p>
          <p className="mt-1 leading-snug text-amber-900/80 dark:text-amber-100/80">
            {tr('Times, morning or evening, and streaks will be wrong here. Open your phone\'s Settings, then Date & time, and turn on both automatic time and automatic time zone.')}
          </p>
        </div>
        <button onClick={hide} aria-label={tr('Hide for today')} className="-m-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-amber-200/60 dark:hover:bg-amber-800/60">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
