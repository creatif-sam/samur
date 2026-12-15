'use client'

import { useMemo } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { appLocale } from '@/lib/i18n'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import type { RoleLike } from '@/lib/planner/roleLinks'
import { weekStart } from '@/lib/roles'
import { weekDays } from '@/lib/planner/week'
import { busyMinutes, formatDuration, formatMinutes, sortByStart } from '@/lib/planner/tasks'
import { dayBar, daysOfMonth, heatStep, monthStats, openHours, shiftMonth, type MonthTasks } from '@/lib/planner/month'

interface MonthCalendarProps {
  selectedDate: Date
  onDateSelect: (date: Date) => void
  // Events by day; a day that hasn't loaded yet is left out
  days: MonthTasks
  // False while the chosen day still loads: nothing can be added to it yet
  ready: boolean
  rolesMap: Record<string, RoleLike>
  onOpenDay: () => void
  // Opens the editor, at this time of the chosen day or at its next free one
  onPlan: (startMinutes?: number) => void
}

// From a free day to a full one
const HEAT = [
  'bg-slate-500/10 text-slate-600 dark:text-slate-400',
  'bg-blue-100 text-blue-900 dark:bg-[#1d3563] dark:text-blue-100',
  'bg-[#a4c5fd] text-blue-950 dark:bg-[#2350a5] dark:text-white',
  'bg-blue-600 text-white dark:bg-[#2f6fe4]',
  'bg-blue-900 text-white dark:bg-[#a9cbff] dark:text-slate-900',
]
const NO_ROLE = '#64748b'

// The month by how full each day is, then the chosen day as a bar with its free hours
export default function MonthCalendar({ selectedDate, onDateSelect, days, ready, rolesMap, onOpenDay, onPlan }: MonthCalendarProps) {
  const { tr } = useTranslation()

  const selectedKey = toLocalDateKey(selectedDate)
  const todayKey = toLocalDateKey(new Date())
  const pick = (key: string) => onDateSelect(parseDateKey(key))
  const format = (key: string, options: Intl.DateTimeFormatOptions) => parseDateKey(key).toLocaleDateString(appLocale(), options)
  const weekdayShort = (key: string) => format(key, { weekday: 'short' }).replace('.', '')
  const shortDay = (key: string | null) => (key ? `${weekdayShort(key)} ${parseDateKey(key).getDate()}` : '–')
  const events = (n: number) => (n === 0 ? tr('No events') : tr('{tasksCount} {tasksCount:event|events}', { tasksCount: n }))

  const month = daysOfMonth(selectedKey)
  const loaded = month.every(d => days[d])
  const stats = useMemo(() => monthStats(daysOfMonth(selectedKey), days, todayKey), [selectedKey, days, todayKey])
  const past = month[month.length - 1] < todayKey
  const current = month.includes(todayKey)

  const tasks = days[selectedKey]
  const bar = useMemo(() => dayBar(sortByStart(tasks ?? [])), [tasks])
  const open = tasks ? openHours(tasks, selectedKey) : []
  const weekday = format(selectedKey, { weekday: 'long' })
  const near = selectedKey === todayKey ? tr('Today')
    : selectedKey === addDays(todayKey, 1) ? tr('Tomorrow')
    : selectedKey === addDays(todayKey, -1) ? tr('Yesterday')
    : null
  const dayTitle = near ? `${near}, ${weekday} ${selectedDate.getDate()}` : `${weekday} ${format(selectedKey, { day: 'numeric', month: 'long' })}`

  const arrow = 'grid h-11 w-11 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-500/10 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
  const pill = 'h-9 whitespace-nowrap rounded-full bg-blue-100/70 px-3.5 text-[13px] font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25'
  const stat = 'block text-lg font-bold leading-snug text-slate-900 first-letter:uppercase dark:text-slate-100'
  const statLabel = 'block text-xs text-slate-600 dark:text-slate-400'

  return (
    <div className="px-2 pb-8 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 pl-1.5 text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
          <span className="inline-block first-letter:uppercase">{format(selectedKey, { month: 'long' })}</span>{' '}
          <span className="font-medium text-slate-600 dark:text-slate-400">{selectedDate.getFullYear()}</span>
        </h2>
        <div className="flex shrink-0 items-center">
          <button onClick={() => pick(shiftMonth(selectedKey, -1))} aria-label={tr('Previous month')} className={arrow}><ChevronLeft size={20} /></button>
          <button onClick={() => pick(shiftMonth(selectedKey, 1))} aria-label={tr('Next month')} className={arrow}><ChevronRight size={20} /></button>
        </div>
      </div>

      <div className={`mt-3 flex justify-between gap-3 px-1.5 transition-opacity ${loaded ? '' : 'invisible opacity-0'}`}>
        <div>
          <span className={stat}>{stats.free}</span>
          <span className={statLabel}>{current ? tr('{n:free day left|free days left}', { n: stats.free }) : tr('{n:free day|free days}', { n: stats.free })}</span>
        </div>
        {past ? (
          <div>
            <span className={stat}>{formatDuration(stats.booked)}</span>
            <span className={statLabel}>{tr('time booked')}</span>
          </div>
        ) : (
          <button disabled={!stats.nextFree} onClick={() => stats.nextFree && pick(stats.nextFree)} className="text-left">
            <span className={stat}>{shortDay(stats.nextFree)}</span>
            <span className={statLabel}>{tr('next free day')}</span>
          </button>
        )}
        <button disabled={!stats.busiest} onClick={() => stats.busiest && pick(stats.busiest)} className="text-left">
          <span className={stat}>{shortDay(stats.busiest)}</span>
          <span className={statLabel}>{tr('busiest day')}</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-xs font-medium text-slate-600 dark:text-slate-400" aria-hidden="true">
        {weekDays(weekStart(selectedKey)).map(day => <span key={day}>{weekdayShort(day)}</span>)}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-[5px]">
        {month.map((day, i) => {
          const on = day === selectedKey
          const list = days[day]
          const minutes = busyMinutes(list ?? [])
          return (
            <button
              key={day}
              onClick={() => pick(day)}
              aria-pressed={on}
              aria-current={day === todayKey ? 'date' : undefined}
              aria-label={[
                format(day, { weekday: 'long', day: 'numeric', month: 'long' }),
                list && events(list.length),
                minutes > 0 && tr('{time} booked', { time: formatDuration(minutes) }),
              ].filter(Boolean).join(', ')}
              style={i === 0 ? { gridColumnStart: parseDateKey(day).getDay() + 1 } : undefined}
              className={`h-[47px] rounded-xl text-[15px] font-semibold tabular-nums transition-colors ${HEAT[heatStep(minutes, stats.busiestMinutes)]} ${on ? 'outline outline-2 outline-offset-2 outline-slate-900 dark:outline-slate-100' : ''} ${day === todayKey ? 'underline decoration-2 underline-offset-4' : ''}`}
            >
              {parseDateKey(day).getDate()}
            </button>
          )
        })}
      </div>

      {/* "Today" sits here so the month's name above keeps its full width */}
      <div className="mt-2.5 flex h-9 items-center justify-between">
        {selectedKey !== todayKey ? <button onClick={() => pick(todayKey)} className={pill}>{tr('Today')}</button> : <span />}
        <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400" aria-hidden="true">
          <span className="mr-1">{tr('Free')}</span>
          {HEAT.map(color => <span key={color} className={`h-4 w-4 rounded-[5px] ${color}`} />)}
          <span className="ml-1">{tr('Full')}</span>
        </div>
      </div>

      <section className="mt-2.5 border-t border-slate-500/15 px-1.5 pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <button onClick={onOpenDay} title={tr('Open plan')} className="group min-w-0 text-left">
            <span className="flex items-center gap-1 text-lg font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-100">
              <span className="inline-block min-w-0 first-letter:uppercase">{dayTitle}</span>
              <ChevronRight size={18} className="shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 dark:text-slate-400" aria-hidden="true" />
            </span>
            <span className="block min-h-5 text-[13px] text-slate-600 dark:text-slate-400">
              {tasks && [events(tasks.length), tasks.length > 0 && tr('{time} booked', { time: formatDuration(busyMinutes(tasks)) })].filter(Boolean).join(' · ')}
            </span>
          </button>
          <button
            onClick={() => onPlan()}
            disabled={!ready}
            aria-label={tr('Add event')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 active:scale-95 disabled:opacity-50"
          >
            <Plus size={20} />
          </button>
        </div>

        <div
          role="img"
          aria-label={bar.blocks.map(b => `${b.task.start} – ${b.task.end} ${b.task.text}`).join(', ') || tr('No events')}
          className="relative mt-3.5 h-[30px] overflow-hidden rounded-[10px] bg-slate-500/10"
        >
          {bar.blocks.map(b => (
            <span
              key={b.task.id}
              title={`${b.task.start} – ${b.task.end} · ${b.task.text}`}
              className="absolute inset-y-0 rounded-lg"
              style={{ left: `${b.left}%`, width: `calc(${b.width}% - 2px)`, backgroundColor: (b.task.role_id && rolesMap[b.task.role_id]?.color) || NO_ROLE }}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs tabular-nums text-slate-600 dark:text-slate-400" aria-hidden="true">
          {bar.hours.map(h => <span key={h}>{formatMinutes(h)}</span>)}
        </div>

        {open.length > 0 && (
          <ul className="mt-2">
            {open.map(g => (
              <li key={g.start} className="flex min-h-[46px] items-center gap-2.5">
                <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatMinutes(g.start)} – {formatMinutes(g.end)}</span>
                <span className="min-w-0 flex-1 text-right text-[13px] leading-tight text-slate-600 dark:text-slate-400">{tr('{time} free', { time: formatDuration(g.end - g.start) })}</span>
                <button onClick={() => onPlan(g.start)} disabled={!ready} aria-label={`${tr('Plan')} ${formatMinutes(g.start)} – ${formatMinutes(g.end)}`} className={pill}>
                  {tr('Plan')}
                </button>
              </li>
            ))}
          </ul>
        )}
        {tasks && open.length === 0 && selectedKey >= todayKey && (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{tr('No free hour left')}</p>
        )}
      </section>
    </div>
  )
}
