'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import type { HabitKey } from '@/lib/habits'
import type { Goal } from '@/lib/types'
import Greeting from '@/components/home/Greeting'
import TodayView from '@/components/home/TodayView'
import WhyView from '@/components/home/WhyView'

// Home has two sides: what to do today, and why you do it
export default function HomePage() {
  const { tr } = useTranslation()
  const [userId, setUserId] = useState<string | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [name, setName] = useState<string | null>() // undefined until it is read
  const [done, setDone] = useState<ReadonlySet<HabitKey> | null>(null)
  const [view, setView] = useState<'today' | 'why'>('today')
  const why = view === 'why'

  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)
      supabase.from('profiles').select('name').eq('id', user.id).maybeSingle().then(({ data }) => setName(data?.name ?? null))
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
      {/* Carries on from the top bar, which has the same colour on Home */}
      <div className="rounded-b-[32px] bg-[#4c1d95] text-white">
        <div className="mx-auto max-w-2xl px-4 pb-[18px]">
          <Greeting name={name} done={done} />
          <div role="group" aria-label={tr('Home')} className="flex gap-1 rounded-[17px] bg-white/15 p-1">
            {([['today', 'Today'], ['why', 'My why']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => show(key)}
                aria-pressed={view === key}
                className={`h-11 flex-1 rounded-[13px] text-base font-semibold transition-colors ${view === key ? 'bg-white text-[#4c1d95]' : 'text-white'}`}
              >
                {tr(label)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-5">
        {/* Both are kept, so switching is instant and nothing half-written is lost */}
        <div hidden={why}><TodayView userId={userId} goals={goals} onHabits={setDone} /></div>
        <div hidden={!why} className="animate-in fade-in duration-300 motion-reduce:animate-none"><WhyView userId={userId} /></div>
      </div>
    </div>
  )
}
