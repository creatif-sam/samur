'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Bell, Book, BookOpen, Bookmark, Check, ChevronDown, ClipboardList, Flag, HandHeart, PenLine, Target, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { appLocale } from '@/lib/i18n'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { createClient } from '@/lib/supabase/client'
import { addDays, parseDateKey, toLocalDateKey } from '@/lib/dates'
import { setEventDone } from '@/lib/planner/complete'
import { fetchRecurringRows } from '@/lib/planner/queries'
import { expandDays, parseMinutes, sortByStart, type PlannerDayRow, type PlannerTask } from '@/lib/planner/tasks'
import { HABIT_ORDER, SCENES, planWeek } from '@/lib/home/plan'
import { loadHomeBook, loadHomePrayer, type HomeBook, type HomePrayer } from '@/lib/home/week'
import { FALLBACK_VERSE, loadDailyVerse } from '@/lib/dailyVerse'
import { HABITS, currentStreak, lastNDays, type HabitKey } from '@/lib/habits'
import { isReviewDue, type MemoryVerse } from '@/lib/meditations/memoryVerse'
import { dayReading, formatReading, getPlan, planStatus, type PlanEnrollment } from '@/lib/bible/plans'
import { isOverdue, sortGoals } from '@/lib/goals'
import type { Goal } from '@/lib/types'
import FoldCard from './FoldCard'
import GratitudeRow from './GratitudeRow'
import HabitCard from './HabitCard'
import HomeRow from './HomeRow'
import NextOrWeek from './NextOrWeek'
import PartnerCheckinRow from './PartnerCheckinRow'
import PlanWeek from './PlanWeek'
import VideoOfTheDay from './VideoOfTheDay'

const HISTORY_DAYS = 60

type HabitData = Record<HabitKey, Set<string>>

// Each habit's icon and short word
const LOOK: Record<HabitKey, { icon: LucideIcon; word: string }> = {
  prayer: { icon: HandHeart, word: 'Pray' },
  bible: { icon: BookOpen, word: 'Bible' },
  meditation: { icon: PenLine, word: 'Meditate' },
  verse: { icon: Bookmark, word: 'Verse' },
  reading: { icon: Book, word: 'Read' },
}

// The plan for today: the week so far, a card for each habit, what comes next, and the rest folded away
export default function TodayView({ userId, goals, theme, onWhy }: { userId: string | null; goals: Goal[]; theme: string; onWhy: () => void }) {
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
  const [prayer, setPrayer] = useState<HomePrayer | null>(null)
  const [book, setBook] = useState<HomeBook | null>(null)
  const [verseRef, setVerseRef] = useState('')
  // The card that is open: the next habit to do, until one is picked by hand
  const [picked, setPicked] = useState<HabitKey | 'none' | null>(null)
  const [showRest, setShowRest] = useState(false)
  const [thanksWaits, setThanksWaits] = useState(false)
  const [checkinWaits, setCheckinWaits] = useState(false)
  const [showStreaks, setShowStreaks] = useState(false)
  const [rockTicks, setRockTicks] = useState(0)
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

  // What the cards say; each one has its own words when nothing is found
  useEffect(() => {
    if (!userId) return
    loadHomePrayer(supabase, userId, today).then(setPrayer).catch(() => {})
    loadHomeBook(supabase, userId).then(setBook).catch(() => {})
    loadDailyVerse().catch(() => FALLBACK_VERSE).then(v => setVerseRef(v.ref))
  }, [userId, today])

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
        if (task.rock_id) setRockTicks(n => n + 1)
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
  const percent = rows.filter(h => h.done).length * 20
  const openKey = picked ?? (habits ? rows.find(h => !h.done)?.key : undefined)
  const waiting = dueGoals.length + Number(thanksWaits) + Number(checkinWaits)
  const say: Record<HabitKey, { title: string; chips: string[] }> = {
    prayer: prayer ? { title: prayer.title, chips: [prayer.thanks ? tr('Give thanks') : tr('From your prayer list')] } : { title: tr('Five minutes with God'), chips: [] },
    bible: { title: plan?.label || tr('Open your Bible'), chips: plan ? [tr(plan.title), ...(plan.behind > 0 ? [tr('{n} behind', { n: plan.behind })] : [])] : [] },
    meditation: { title: verseRef || '\u00a0', chips: [tr('Verse of the day')] },
    verse: { title: reviewsDue > 0 ? tr('{reviewsDue} {reviewsDue:verse|verses} to review', { reviewsDue }) : tr('Learn a verse by heart'), chips: [tr('Memory verse')] },
    reading: book ? { title: book.title, chips: [tr('Page {page} of {total}', { page: book.page, total: book.total })] } : { title: tr('Pick up a book'), chips: [] },
  }

  return (
    <div className="space-y-5 pt-2">
      <PlanWeek days={planWeek(habits, today)} />

      <section>
        <div className="flex items-center gap-0.5">
          <h2 className="text-[17px] font-semibold">{tr('Progress today')}</h2>
          <HelpTip topic="home.today" align="left" tone="onDark" />
          <button onClick={() => setShowStreaks(s => !s)} aria-expanded={showStreaks} className="-my-2 ml-auto flex min-h-11 items-center gap-1 text-[17px] font-semibold tabular-nums text-[#ffd166]">
            {habits ? `${percent}%` : ''}
            <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${showStreaks ? 'rotate-180' : ''}`} aria-hidden />
            <span className="sr-only">{tr('Streaks')}</span>
          </button>
        </div>
        <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[#ffd166] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
        </div>

        {showStreaks && habits && (
          <div className="mt-4 space-y-2">
            {rows.map(h => (
              <div key={h.key} className="flex items-center gap-2">
                <span className="w-[72px] truncate text-[13px] font-medium">{tr(h.word)}</span>
                <div className="grid flex-1 grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
                  {lastNDays(today, 14).map(d => (
                    <span key={d} title={d} className={`aspect-square rounded-[4px] ${habits[h.key].has(d) ? 'bg-[#ffd166]' : 'bg-white/15'} ${d === today ? 'ring-1 ring-white' : ''}`} />
                  ))}
                </div>
              </div>
            ))}
            <p className="text-[13px] text-violet-200">{tr('Last 14 days. A streak keeps going until the end of today.')}</p>
          </div>
        )}
      </section>

      <div className="space-y-2.5">
        {rows.map(h => (
          <HabitCard
            key={h.key}
            icon={h.icon}
            name={tr(h.word)}
            scene={SCENES[h.key]}
            streak={habits && h.streak}
            done={h.done}
            open={openKey === h.key}
            onToggle={() => setPicked(openKey === h.key ? 'none' : h.key)}
            {...say[h.key]}
            href={h.href}
            go={tr('Open {name}', { name: tr(h.label) })}
          />
        ))}
      </div>

      <NextOrWeek userId={userId} today={today} refresh={rockTicks}>
        {upcoming.map(t => (
          <div key={t.id} className="flex min-h-[54px] items-center border-t border-white/15">
            <Link href="/protected/planner" className="flex min-h-[54px] min-w-0 flex-1 items-center">
              <span className="w-[62px] shrink-0 text-base font-bold tabular-nums text-[#ffd166]">{t.start}</span>
              <span className={`min-w-0 flex-1 truncate text-base font-medium ${t.completed ? 'text-violet-200 line-through' : ''}`}>{t.text}</span>
              {!t.completed && parseMinutes(t.start) <= nowMinutes && <span className="ml-2 shrink-0 text-[13px] font-semibold text-[#ffd166]">{tr('Now')}</span>}
            </Link>
            <button onClick={() => toggle(t)} aria-pressed={t.completed} aria-label={t.completed ? tr('Mark {text} not done', { text: t.text }) : tr('Mark {text} done', { text: t.text })} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center">
              <span className={`grid h-[26px] w-[26px] place-items-center rounded-full ${t.completed ? 'bg-[#ffd166] text-[#4c1d95]' : 'border-2 border-violet-300'}`}>
                {t.completed && <Check className="h-[15px] w-[15px]" strokeWidth={3} />}
              </span>
            </button>
          </div>
        ))}
        {upcoming.length === 0 && (
          <Link href="/protected/planner" className="flex min-h-[54px] items-center border-t border-white/15 text-base text-violet-200">
            {!loaded ? '' : tasks.length === 0 ? tr('Nothing planned yet. Plan your day') : tasks.every(t => t.completed) ? tr('All done for today 🎉') : tr('Nothing else planned today')}
          </Link>
        )}
      </NextOrWeek>

      <VideoOfTheDay userId={userId} today={today} />

      <div className="space-y-2.5">
        {/* Easily forgotten. Each line goes once it is done, except the gratitude, which can be read again */}
        <FoldCard icon={Bell} title={tr('Don’t forget')} note={waiting > 0 ? tr('{n} {n:thing|things} waiting', { n: waiting }) : tr('Nothing waiting')} open={showRest} onClick={() => setShowRest(o => !o)}>
          <GratitudeRow userId={userId} onWaiting={setThanksWaits} />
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
          <PartnerCheckinRow userId={userId} onWaiting={setCheckinWaits} />
        </FoldCard>
        <FoldCard icon={Flag} title={tr('My why')} note={theme || tr('Your themes, mission and vision')} onClick={onWhy} />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Link href="/protected/analytics" className={BUTTON}><BarChart3 className="h-[18px] w-[18px] shrink-0" />{tr('Analytics')}</Link>
        <Link href="/protected/planner/review" className={BUTTON}><ClipboardList className="h-[18px] w-[18px] shrink-0" />{tr('Weekly review')}</Link>
      </div>
    </div>
  )
}

const BUTTON = 'flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-white/10 px-2 text-center text-[15px] font-semibold'
