'use client'

import { useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { appLocale } from '@/lib/i18n'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { weekStart } from '@/lib/roles'
import { weekDays } from '@/lib/planner/week'

interface TopCalendarProps {
  selectedDate: Date
  onChange: (date: Date) => void
  // Events per day (YYYY-MM-DD); a day that hasn't loaded yet is left out
  counts: Record<string, number>
}

const MAX_BARS = 5

// The day on screen in large type, and its week (Sunday to Saturday) under it: one small
// bar per event, so the busy and the free days show at a glance.
export default function TopCalendar({ selectedDate, onChange, counts }: TopCalendarProps) {
  const { tr } = useTranslation()
  const dateInputRef = useRef<HTMLInputElement>(null)

  const selectedKey = toLocalDateKey(selectedDate)
  const todayKey = toLocalDateKey(new Date())
  const pick = (key: string) => onChange(parseDateKey(key))
  const format = (key: string, options: Intl.DateTimeFormatOptions) => parseDateKey(key).toLocaleDateString(appLocale(), options)
  const events = (n: number) => (n === 0 ? tr('No events') : tr('{tasksCount} {tasksCount:event|events}', { tasksCount: n }))

  const weekday = format(selectedKey, { weekday: 'long' })
  const near = selectedKey === todayKey ? tr('Today')
    : selectedKey === addDays(todayKey, 1) ? tr('Tomorrow')
    : selectedKey === addDays(todayKey, -1) ? tr('Yesterday')
    : format(selectedKey, { month: 'long', year: 'numeric' })
  const count = counts[selectedKey]

  const arrow = 'grid h-11 w-11 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-500/10 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'

  return (
    <div>
      <div className="flex items-end justify-between gap-2">
        <button
          onClick={() => dateInputRef.current?.showPicker()}
          title={tr('Choose a date')}
          className="relative min-w-0 rounded-xl px-2 text-left"
        >
          <span className="block text-[13px] font-semibold text-blue-700 first-letter:uppercase dark:text-blue-300">{near}</span>
          <span className="block text-[26px] font-bold leading-tight tracking-tight text-slate-900 first-letter:uppercase dark:text-slate-100">{weekday}</span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          {selectedKey !== todayKey && (
            <button
              onClick={() => pick(todayKey)}
              className="h-9 whitespace-nowrap rounded-full bg-blue-100/70 px-3.5 text-[13px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
            >
              {tr('Today')}
            </button>
          )}
          <button onClick={() => pick(addDays(selectedKey, -1))} aria-label={tr('Previous day')} className={arrow}><ChevronLeft size={20} /></button>
          <button onClick={() => pick(addDays(selectedKey, 1))} aria-label={tr('Next day')} className={arrow}><ChevronRight size={20} /></button>
        </div>
      </div>
      {/* On its own line, so the count is never cut off next to the buttons */}
      <p className="px-2 text-sm text-slate-600 dark:text-slate-400">
        {format(selectedKey, { day: 'numeric', month: 'long' })}{count !== undefined && ` · ${events(count)}`}
      </p>

      <div className="mt-4 grid grid-cols-7 gap-1">
        {weekDays(weekStart(selectedKey)).map(day => {
          const on = day === selectedKey
          const n = counts[day]
          return (
            <button
              key={day}
              onClick={() => pick(day)}
              aria-pressed={on}
              aria-label={[format(day, { weekday: 'long', day: 'numeric', month: 'long' }), n !== undefined && events(n)].filter(Boolean).join(', ')}
              className={`flex flex-col items-center gap-2 rounded-[14px] py-2.5 transition-colors ${on ? 'bg-blue-100/70 dark:bg-blue-500/15' : 'hover:bg-slate-500/10'}`}
            >
              <span className="flex h-[42px] flex-col justify-end gap-[3px]">
                {Array.from({ length: Math.min(n ?? 0, MAX_BARS) }, (_, i) => (
                  <span key={i} className={`h-1.5 w-6 rounded-[3px] ${on ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                ))}
              </span>
              <span className="flex flex-col items-center">
                <span className={`text-[17px] font-bold leading-snug tabular-nums ${on || day === todayKey ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-slate-100'}`}>
                  {parseDateKey(day).getDate()}
                </span>
                <span className={`text-xs font-medium ${on ? 'text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-400'}`}>
                  {format(day, { weekday: 'short' }).replace('.', '')}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <input
        ref={dateInputRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={selectedKey}
        onChange={e => { if (e.target.value) pick(e.target.value) }}
        className="sr-only"
      />
    </div>
  )
}
