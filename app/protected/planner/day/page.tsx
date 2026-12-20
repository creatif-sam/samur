'use client'

import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import DailyPlanner from '@/components/planner/DailyPlanner'
import { Button } from '@/components/ui/button'
import { Clock, Wallet } from 'lucide-react'
import MoneyTabs from '@/components/planner/money/MoneyTabs'

type PlanningMode = 'time' | 'money'

// False while the page the server built is being brought to life, true after. That page was
// built once, ahead of time, so its "today" is the build day, in English and the build
// machine's date format: the planner waits for the browser to draw the real day.
const noSubscribe = () => () => {}
const useInBrowser = () => useSyncExternalStore(noSubscribe, () => true, () => false)

export default function DayPlannerPage(): React.JSX.Element {
  const { tr } = useTranslation()
  const [mode, setMode] = useState<PlanningMode>('time')
  const inBrowser = useInBrowser()

  // ?mode=money opens Money straight away (the monthly recap notification links here)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'money') setMode('money')
  }, [])

  return (
    // Changed to use 'text-foreground' for automatic theme text switching
    <div className="flex flex-col gap-4 px-3 pb-20 max-w-xl mx-auto text-foreground">
      <div className="flex items-center justify-center gap-1 text-lg font-semibold">
        {tr('Daily Planning')}
        <HelpTip topic="planner.page" align="left" />
      </div>

      {/* bg-muted automatically handles light/dark background for the tab track */}
      <div className="flex gap-2 rounded-xl bg-muted p-1 justify-center">
        <TabButton
          active={mode === 'time'}
          onClick={() => setMode('time')}
          label={tr('Time')}
          icon={<Clock size={16} />}
        />
        <TabButton
          active={mode === 'money'}
          onClick={() => setMode('money')}
          label={tr('Money')}
          icon={<Wallet size={16} />}
        />
      </div>

      {/* bg-background: Switches between white (light) and your dark hex (dark).
         border: Switches between light gray and dark gray borders.
      */}
      <div className="rounded-xl border bg-background p-3 flex justify-center transition-colors duration-300">
        <div className="w-full">
          {mode === 'time' && (inBrowser ? <DailyPlanner /> : (
            <div className="flex flex-col gap-3" aria-hidden>
              <div className="h-24 rounded-3xl bg-slate-200/60 dark:bg-slate-800/60 animate-pulse" />
              <div className="h-20 rounded-3xl bg-slate-200/50 dark:bg-slate-800/50 animate-pulse" />
              <div className="h-20 rounded-3xl bg-slate-200/40 dark:bg-slate-800/40 animate-pulse" />
            </div>
          ))}

          {mode === 'money' && (
            <div className="text-sm text-muted-foreground text-center py-10">
              {mode === 'money' && <MoneyTabs />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function TabButton({
  label,
  icon,
  active,
  onClick,
}: {
  label: string
  icon: React.ReactNode
  active: boolean
  onClick: () => void
}) {
  const { tr } = useTranslation()
  return (
    <Button
      onClick={onClick}
      variant="ghost"
      className={`flex-1 rounded-lg text-sm transition-all flex items-center justify-center gap-2 ${
        active
          ? 'bg-violet-600 text-white shadow-md' // Violet stays violet, text stays white for contrast
          : 'bg-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground' 
      }`}
    >
      {icon}
      <span>{tr(label)}</span>
    </Button>
  )
}