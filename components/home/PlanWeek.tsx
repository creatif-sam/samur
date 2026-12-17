'use client'

import { Flame } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { appLocale } from '@/lib/i18n'
import { parseDateKey } from '@/lib/dates'
import type { PlanDay } from '@/lib/home/plan'

const ROUND = 2 * Math.PI * 19

// Seven rings, filled by the habits of each day; a day with all five is gold, with a flame
export default function PlanWeek({ days }: { days: PlanDay[] }) {
  const { tr } = useTranslation()
  return (
    <ol className="grid grid-cols-7">
      {days.map(d => (
        <li key={d.key} aria-current={d.today ? 'date' : undefined} className="flex flex-col items-center gap-2">
          <span className="sr-only">
            {parseDateKey(d.key).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric' })}{d.done === null ? '' : `: ${tr('{n} of {total}', { n: d.done, total: 5 })}`}
          </span>
          <span aria-hidden className={`text-sm ${d.today ? 'font-bold' : 'font-medium text-violet-200'}`}>{d.name}</span>
          <span aria-hidden data-done={d.done ?? ''} className="relative grid aspect-square w-[88%] max-w-11 place-items-center">
            <svg viewBox="0 0 44 44" className="absolute inset-0 h-full w-full">
              <circle cx="22" cy="22" r="19" fill={d.done === 5 ? '#ffd166' : 'rgba(255,255,255,0.08)'} stroke={d.done === 5 ? '#ffd166' : 'rgba(255,255,255,0.2)'} strokeWidth="4" />
              {!!d.done && d.done < 5 && <circle cx="22" cy="22" r="19" fill="none" stroke="#ffd166" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(ROUND * d.done) / 5} ${ROUND}`} transform="rotate(-90 22 22)" />}
            </svg>
            {d.done === 5
              ? <Flame className="relative h-[22px] w-[22px] fill-current text-[#4c1d95]" />
              : <span className={`relative text-[15px] tabular-nums ${d.today ? 'font-bold' : d.done === null ? 'text-violet-200' : 'font-medium'}`}>{d.date}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
