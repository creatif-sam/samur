'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Book, BookOpen, Bookmark, Check, ChevronDown, ClipboardList, Flame, HandHeart, PenLine, Target, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { createClient } from '@/lib/supabase/client'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { setEventDone } from '@/lib/planner/complete'
import { fetchRecurringRows } from '@/lib/planner/queries'
import { expandDays, parseMinutes, sortByStart, type PlannerDayRow, type PlannerTask } from '@/lib/planner/tasks'
import { HABIT_ORDER } from '@/lib/home/greeting'
import { HABITS, currentStreak, lastNDays, type HabitKey } from '@/lib/habits'
import { isReviewDue, type MemoryVerse } from '@/lib/meditations/memoryVerse'
import { dayReading, formatReading, getPlan, planStatus, type PlanEnrollment } from '@/lib/bible/plans'
import { isOverdue, sortGoals } from '@/lib/goals'
import type { Goal } from '@/lib/types'
import GratitudeRow from './GratitudeRow'
import HomeRow from './HomeRow'
import PartnerCheckinRow from './PartnerCheckinRow'
import VideoOfTheDay from './VideoOfTheDay'

const HISTORY_DAYS = 60

type HabitData = Record<HabitKey, Set<string>>

// The row of circles: a drawn icon and a short word
const LOOK: Record<HabitKey, { icon: LucideIcon; word: string }> = {
  prayer: { icon: HandHeart, word: 'Pray' },
  bible: { icon: BookOpen, word: 'Bible' },
  meditation: { icon: PenLine, word: 'Meditate' },
  verse: { icon: Bookmark, word: 'Verse' },
  reading: { icon: Book, word: 'Read' },
}

// What to do today: the daily habits, what comes next, and the things easily forgotten
export default function TodayView({ userId, goals, onHabits }: { userId: string | null; goals: Goal[]; onHabits: (doneToday: ReadonlySet<HabitKey>) => void }) {
  const { tr } = useTranslation()
  const supabase = createClient()
  const now = new Date()
  const today = toLocalDateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const [tasks, setTasks] = useState<PlannerTask[]>([])
  const [loaded, setLoaded] = useState(false)
  const [touched, setTouched] = useState<string[]>([]) // events ticked here stay in view, so a tick can be undone
  const [habits, setHabits] = useState<HabitData | null>(null)
  const [reviewsDue, setReviewsDue] = useState(0)
  const [plan, setPlan] = useState<{ title: string; label: string; first: { book: string; chapter: number } | null; behind: number } | null>(null)
  const [showStreaks, setShowStreaks] = useState(false)
  const saving = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    if (!userId) return
    const since = addDays(today, -HISTORY_DAYS)
    const sinceIso = new Date(`${since}T00:00:00`).toISOString()
    const keyOf = (ts: string) => toLocalDateKey(new Date(ts))

    ;(async () => {
      const [dayRes, recurring, prayer, meditations, readingLogs, bible, verses, plans] = await Promise.all([
        supabase.from('planner_days').select('day, user_id, tasks, completed_task_ids').eq('user_id', userId).eq('day', today).maybeSingle(),
        fetchRecurringRows(supabase, [userId], today).catch(() => [] as PlannerDayRow[]),
        supabase.from('prayer_sessions').select('date').eq('user_id', userId).eq('completed', true).gte('date', since),
        supabase.from('meditations').select('created_at').eq('author_id', userId).gte('created_at', sinceIso),
        supabase.from('reading_logs').select('reading_date').eq('user_id', userId).gte('reading_date', since),
        supabase.from('bible_reading_log').select('day').eq('user_id', userId).gte('day', since),
        supabase.from('memory_verses').select('*').eq('user_id', userId).order('day', { ascending: false }).limit(60),
        supabase.from('bible_plans').select('*').eq('user_id', userId),
      ])

      const [todayTasks] = expandDays({
        userId,
        rows: dayRes.data ? [dayRes.data as PlannerDayRow] : [],
        recurringRows: recurring,
        from: today,
        to: today,
      })
      setTasks(todayTasks.tasks)

      setLoaded(true)

      const verseRows = (verses.data ?? []) as MemoryVerse[]
      setReviewsDue(verseRows.filter(v => isReviewDue(v, today)).length)

      const found: HabitData = {
        prayer: new Set((prayer.data ?? []).map((r: { date: string }) => r.date)),
        meditation: new Set((meditations.data ?? []).map((r: { created_at: string }) => keyOf(r.created_at))),
        reading: new Set((readingLogs.data ?? []).map((r: { reading_date: string }) => r.reading_date)),
        bible: new Set((bible.data ?? []).map((r: { day: string }) => r.day)),
        verse: new Set(verseRows.map(v => v.day)),
      }
      setHabits(found)
      onHabits(new Set(HABIT_ORDER.filter(k => found[k].has(today))))

      // First active reading plan that still has days left
      for (const e of (plans.data ?? []) as PlanEnrollment[]) {
        const p = getPlan(e.plan_key)
        if (!p) continue
        const status = planStatus(p, e, today)
        if (status.finished) continue
        const chapters = dayReading(p, status.nextDay!)
        setPlan({
          title: p.title,
          label: status.caughtUpToday ? '' : formatReading(chapters),
          first: status.caughtUpToday ? null : chapters[0] ?? null,
          behind: status.behind,
        })
        break
      }
    })()
  }, [userId])

  const upcoming = useMemo(() => {
    const ahead = (t: PlannerTask) => !t.completed && (parseMinutes(t.end) > nowMinutes || parseMinutes(t.end) <= parseMinutes(t.start))
    return sortByStart(tasks).filter(t => touched.includes(t.id) || ahead(t)).slice(0, 3)
  }, [tasks, touched, nowMinutes])

  const dueGoals = useMemo(() => {
    const weekAhead = addDays(today, 7)
    return sortGoals(goals.filter(g => g.status !== 'done' && g.due_date && g.due_date.slice(0, 10) <= weekAhead)).slice(0, 3)
  }, [goals, today])

  if (!userId) return null

  function toggle(task: PlannerTask) {
    const done = !task.completed
    const mark = (completed: boolean) => setTasks(ts => ts.map(t => (t.id === task.id ? { ...t, completed } : t)))
    setTouched(ids => (ids.includes(task.id) ? ids : [...ids, task.id]))
    mark(done)
    // One at a time: each save reads the day before writing it
    saving.current = saving.current.then(async () => {
      try {
        const rock = await setEventDone(supabase, userId!, today, task, done)
        if (rock) toast.success(tr('Big rock done: {text} 🎉', { text: rock }))
      } catch {
        mark(!done)
        toast.error(tr("Couldn't save. Check your connection and try again."))
      }
    })
  }

  const readingHref = plan?.first ? `/protected/bible?book=${encodeURIComponent(plan.first.book)}&chapter=${plan.first.chapter}` : '/protected/bible'
  const rows = [...HABITS].sort((a, b) => HABIT_ORDER.indexOf(a.key) - HABIT_ORDER.indexOf(b.key)).map(h => ({
    ...h,
    ...LOOK[h.key],
    href: h.key === 'bible' ? readingHref : h.href,
    done: !!habits?.[h.key].has(today),
    streak: habits ? currentStreak(habits[h.key], today) : 0,
  }))
  const habitsDone = rows.filter(h => h.done).length

  return (
    <div className="space-y-7 pt-6">
      {/* Habits */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-0.5">
            <h2 className={TITLE}>{tr('Daily rhythm')}</h2>
            <HelpTip topic="home.today" align="left" />
          </div>
          {habits && (
            <button onClick={() => setShowStreaks(s => !s)} aria-expanded={showStreaks} className="-my-2 flex min-h-11 items-center gap-1 text-[15px] text-slate-600 dark:text-slate-400">
              {tr('{n} of {total}', { n: habitsDone, total: rows.length })}
              <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${showStreaks ? 'rotate-180' : ''}`} aria-hidden />
              <span className="sr-only">{tr('Streaks')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-5">
          {rows.map(h => (
            <Link key={h.key} href={h.href} aria-label={`${tr(h.label)}${h.done ? `, ${tr('done today')}` : ''}, ${tr('{n}-day streak', { n: h.streak })}`} className="flex flex-col items-center gap-[7px] transition active:scale-95">
              <span className={`grid aspect-square w-[84%] max-w-14 place-items-center rounded-full border-2 ${h.done ? 'border-indigo-700 bg-indigo-700 text-white dark:border-indigo-500 dark:bg-indigo-500' : 'border-slate-400 text-slate-700 dark:border-slate-500 dark:text-slate-200'}`}>
                <h.icon className="h-5 w-5" />
              </span>
              <span className="text-[13px] font-semibold">{tr(h.word)}</span>
              <span className={`flex items-center gap-[3px] text-[13px] tabular-nums ${!habits ? 'invisible' : h.streak > 0 ? 'text-[#8a4b08] dark:text-amber-400' : 'text-slate-500'}`}>
                <Flame className="h-[13px] w-[13px]" strokeWidth={2.4} />{h.streak}
              </span>
            </Link>
          ))}
        </div>

        {showStreaks && habits && (
          <div className="mt-4 space-y-2">
            {rows.map(h => (
              <div key={h.key} className="flex items-center gap-2">
                <span className="w-[72px] truncate text-[13px] font-medium">{tr(h.word)}</span>
                <div className="grid flex-1 grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
                  {lastNDays(today, 14).map(d => (
                    <span key={d} title={d} className={`aspect-square rounded-[4px] ${habits[h.key].has(d) ? 'bg-indigo-700 dark:bg-indigo-500' : 'bg-slate-200 dark:bg-white/10'} ${d === today ? 'ring-1 ring-indigo-700 dark:ring-indigo-300' : ''}`} />
                  ))}
                </div>
              </div>
            ))}
            <p className="text-[13px] text-slate-600 dark:text-slate-400">{tr('Last 14 days. A streak keeps going until the end of today.')}</p>
          </div>
        )}
      </section>

      {/* Planner */}
      <section>
        <h2 className={`${TITLE} mb-2`}>{tr('Next up')}</h2>
        {upcoming.map(t => (
          <div key={t.id} className="flex min-h-[54px] items-center border-t border-slate-200 dark:border-white/10">
            <Link href="/protected/planner" className="flex min-h-[54px] min-w-0 flex-1 items-center">
              <span className="w-[62px] shrink-0 text-base font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{t.start}</span>
              <span className={`min-w-0 flex-1 truncate text-base font-medium ${t.completed ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}>{t.text}</span>
              {!t.completed && parseMinutes(t.start) <= nowMinutes && <span className="ml-2 shrink-0 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">{tr('Now')}</span>}
            </Link>
            <button onClick={() => toggle(t)} aria-pressed={t.completed} aria-label={t.completed ? tr('Mark {text} not done', { text: t.text }) : tr('Mark {text} done', { text: t.text })} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center">
              <span className={`grid h-[26px] w-[26px] place-items-center rounded-full ${t.completed ? 'bg-indigo-700 text-white dark:bg-indigo-500' : 'border-2 border-slate-400 dark:border-slate-500'}`}>
                {t.completed && <Check className="h-[15px] w-[15px]" strokeWidth={3} />}
              </span>
            </button>
          </div>
        ))}
        {upcoming.length === 0 && (
          <Link href="/protected/planner" className="flex min-h-[54px] items-center border-t border-slate-200 text-base text-slate-600 dark:border-white/10 dark:text-slate-400">
            {!loaded ? '' : tasks.length === 0 ? tr('Nothing planned yet. Plan your day') : tasks.every(t => t.completed) ? tr('All done for today 🎉') : tr('Nothing else planned today')}
          </Link>
        )}
      </section>

      <VideoOfTheDay userId={userId} today={today} />

      {/* Easily forgotten. Each line goes once it is done, except the gratitude, which can be read again */}
      <section>
        <h2 className={`${TITLE} mb-2`}>{tr('Don’t forget')}</h2>
        {plan?.first && (
          <HomeRow icon={BookOpen} href={readingHref} title={plan.label} note={tr(plan.title) + (plan.behind > 0 ? tr(' · {behind} behind', { behind: plan.behind }) : '')} />
        )}
        {reviewsDue > 0 && (
          <HomeRow icon={Bookmark} href="/protected/posts?tab=meditations" title={tr('{reviewsDue} {reviewsDue:verse|verses} to review', { reviewsDue })} note={tr('Memory verse')} />
        )}
        <GratitudeRow userId={userId} />
        {dueGoals.map(g => {
          const due = g.due_date!.slice(0, 10)
          const late = isOverdue(g)
          return (
            <HomeRow
              key={g.id}
              icon={Target}
              href={`/protected/goals/${g.id}`}
              title={g.title}
              late={late}
              note={late ? tr('Goal overdue') : due === today ? tr('Goal due today') : tr('Goal due {day}', { day: parseDateKey(due).toLocaleDateString(appLocale(), { weekday: 'long' }) })}
            />
          )
        })}
        <PartnerCheckinRow userId={userId} />
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        <Link href="/protected/analytics" className={BUTTON}><BarChart3 className="h-[18px] w-[18px] shrink-0" />{tr('Analytics')}</Link>
        <Link href="/protected/planner/review" className={BUTTON}><ClipboardList className="h-[18px] w-[18px] shrink-0" />{tr('Weekly review')}</Link>
      </div>
    </div>
  )
}

const TITLE = 'text-xl font-bold tracking-tight'
const BUTTON = 'flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-[#e7e9f8] px-2 text-center text-[15px] font-semibold text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200'
