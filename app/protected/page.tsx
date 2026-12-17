'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import type { Goal } from '@/lib/types'
import TodayView from '@/components/home/TodayView'
import WhyView from '@/components/home/WhyView'

// Home has two sides: what to do today, and why you do it. The greeting is in the top bar.
export default function HomePage() {
  const { tr } = useTranslation()
  const [userId, setUserId] = useState<string | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [theme, setTheme] = useState('')
  const [why, setWhy] = useState(false)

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

  function show(next: boolean) {
    setWhy(next)
    window.scrollTo(0, 0)
  }

  return (
    // The colour carries on from the top bar, and runs on under the bottom one
    <div className="-mb-20 min-h-dvh bg-[#4c1d95] pb-28 text-white dark:bg-[#1b0f38]">
      <div className="mx-auto max-w-2xl px-4">
        {/* Both are kept, so switching is instant and nothing half-written is lost */}
        <div hidden={why}><TodayView userId={userId} goals={goals} theme={theme} onWhy={() => show(true)} /></div>
        <div hidden={!why} className="px-1 animate-in fade-in duration-300 motion-reduce:animate-none">
          <button onClick={() => show(false)} className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-base font-semibold">
            <ChevronLeft className="h-6 w-6" aria-hidden />{tr('Today')}
          </button>
          <WhyView userId={userId} onTheme={setTheme} />
        </div>
      </div>
    </div>
  )
}
