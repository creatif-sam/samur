'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import type { Goal } from '@/lib/types'
import TodayView from '@/components/home/TodayView'
import WhyView from '@/components/home/WhyView'

// Home has two sides: what to do today, and why you do it
export default function HomePage() {
  const { tr } = useTranslation()
  const [userId, setUserId] = useState<string | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [view, setView] = useState<'today' | 'why'>('today')
  const why = view === 'why'

  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)
      const { data } = await supabase.from('goals').select('*').or(`owner_id.eq.${user.id},partner_id.eq.${user.id}`)
      setGoals(data ?? [])
    })()
  }, [])

  function show(next: 'today' | 'why') {
    setView(next)
    window.scrollTo(0, 0)
  }

  return (
    // The colour runs on under the bottom bar
    <div className={`-mb-20 min-h-[calc(100dvh-4rem)] pb-28 ${why ? 'bg-[#1e1b5e] text-white' : 'bg-[#f8f9fc] text-slate-900 dark:bg-background dark:text-foreground'}`}>
      <div className="mx-auto max-w-2xl px-5 pt-[18px]">
        <h1 className="sr-only">{tr('Home')}</h1>
        <div role="group" aria-label={tr('Home')} className={`flex gap-1 rounded-[17px] p-1 ${why ? 'bg-white/15' : 'bg-slate-200 dark:bg-white/10'}`}>
          {([['today', 'Today'], ['why', 'My why']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => show(key)}
              aria-pressed={view === key}
              className={`h-11 flex-1 rounded-[13px] text-base font-semibold transition-colors ${
                view === key
                  ? why ? 'bg-white text-[#1e1b5e]' : 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                  : why ? 'text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tr(label)}
            </button>
          ))}
        </div>

        {/* Both are kept, so switching is instant and nothing half-written is lost */}
        <div hidden={why}><TodayView userId={userId} goals={goals} /></div>
        <div hidden={!why} className="animate-in fade-in duration-300 motion-reduce:animate-none"><WhyView userId={userId} /></div>
      </div>
    </div>
  )
}
