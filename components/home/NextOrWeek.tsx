'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { loadHomeRocks, saveRockDone, type HomeRock } from '@/lib/home/week'

const PANEL = 'rounded-[28px] bg-white/10 px-5 pb-1.5 pt-2.5'

// What comes next today (the children), with this week's big rocks one tap away.
// The second heading is only there when the week has rocks. `refresh` changes when an
// event that serves a rock was ticked, as that can finish the rock.
export default function NextOrWeek({ userId, today, refresh, children }: { userId: string; today: string; refresh: number; children: ReactNode }) {
  const { tr } = useTranslation()
  const [rocks, setRocks] = useState<HomeRock[]>([])
  const [picked, setPicked] = useState<'next' | 'week'>('next')

  useEffect(() => {
    let stale = false
    loadHomeRocks(createClient(), userId, today).then(r => { if (!stale) setRocks(r) }).catch(() => {})
    return () => { stale = true }
  }, [userId, today, refresh])

  if (rocks.length === 0) {
    return (
      <section className={PANEL}>
        <h2 className="mb-2 pt-2 text-xl font-bold tracking-tight">{tr('Next up')}</h2>
        {children}
      </section>
    )
  }

  async function toggle(rock: HomeRock) {
    const mark = (done: boolean) => setRocks(rs => rs.map(r => (r.id === rock.id ? { ...r, done } : r)))
    mark(!rock.done)
    try {
      await saveRockDone(createClient(), userId, rock.id, !rock.done)
    } catch {
      mark(rock.done)
      toast.error(tr("Couldn't save. Check your connection and try again."))
    }
  }

  const week = picked === 'week'
  return (
    <section className={PANEL}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-6 max-[359px]:gap-x-4">
        {([['next', 'Next up'], ['week', 'This week']] as const).map(([key, label]) => (
          <h2 key={key} className="whitespace-nowrap text-xl font-bold tracking-tight max-[359px]:text-lg">
            <button onClick={() => setPicked(key)} aria-pressed={picked === key} className={`min-h-11 ${picked === key ? '' : 'text-violet-200'}`}>
              <span className={`border-b-[3px] pb-[5px] ${picked === key ? 'border-[#ffd166]' : 'border-transparent'}`}>{tr(label)}</span>
            </button>
          </h2>
        ))}
        {week && <span className="ml-auto whitespace-nowrap text-[15px] text-violet-200">{tr('{n} of {total}', { n: rocks.filter(r => r.done).length, total: rocks.length })}</span>}
      </div>

      {!week ? children : rocks.map(r => (
        <div key={r.id} className="flex min-h-[61px] items-center border-t border-white/15">
          <Link href="/protected/goals?tab=week" className="min-w-0 flex-1 py-2">
            <span className={`line-clamp-2 break-words text-base font-medium leading-snug ${r.done ? 'text-violet-200 line-through' : ''}`}>{r.text}</span>
            <span className="mt-0.5 flex items-center gap-2 text-sm text-violet-200">
              <span className="truncate">{tr(r.role)}</span>
              {r.target > 1 && !r.done && (
                <span className="flex shrink-0 items-center gap-1.5">
                  <span aria-hidden className="flex gap-1">
                    {Array.from({ length: r.target }, (_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < r.sessions ? 'bg-[#ffd166]' : 'bg-white/30'}`} />)}
                  </span>
                  {tr('{n} of {total}', { n: r.sessions, total: r.target })}
                </span>
              )}
            </span>
          </Link>
          <button onClick={() => toggle(r)} aria-pressed={r.done} aria-label={r.done ? tr('Mark {text} not done', { text: r.text }) : tr('Mark {text} done', { text: r.text })} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center">
            <span className={`grid h-[26px] w-[26px] place-items-center rounded-full ${r.done ? 'bg-[#ffd166] text-[#4c1d95]' : 'border-2 border-violet-300'}`}>
              {r.done && <Check className="h-[15px] w-[15px]" strokeWidth={3} />}
            </span>
          </button>
        </div>
      ))}
    </section>
  )
}
