'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { RING, SKY, dayLine, helloTo, partOfDay } from '@/lib/home/greeting'
import type { HabitKey } from '@/lib/habits'

// Hello, what is next, and the sky of the hour with today's habits drawn around it
export default function Greeting({ name, done }: { name: string | null | undefined; done: ReadonlySet<HabitKey> | null }) {
  useTranslation() // redraw when the language changes
  // Read in the browser only: the server's clock is not the visitor's
  const [hour, setHour] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setHour(new Date().getHours())
    tick()
    const timer = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const part = hour === null ? null : partOfDay(hour)
  // Nothing until the name is known, so it doesn't jump
  const hello = part && name !== undefined ? helloTo(name, part) : '\u00a0'

  return (
    <div className="flex items-center gap-[18px] px-1 pb-[22px] pt-4">
      <svg aria-hidden="true" viewBox="0 0 100 100" className="h-[108px] w-[108px] shrink-0">
        {RING.map(({ key, d }) => (
          <path key={key} d={d} data-done={!!done?.has(key)} fill="none" strokeWidth="5" strokeLinecap="round" className={`transition-[stroke] duration-500 motion-reduce:transition-none ${done?.has(key) ? 'stroke-[#ffd166]' : 'stroke-white/30'}`} />
        ))}
        <clipPath id="home-sky"><circle cx="38" cy="38" r="38" /></clipPath>
        <g transform="translate(12 12)" clipPath="url(#home-sky)">
          <rect width="76" height="76" fill={part ? SKY[part].sky : '#5b3aa8'} />
          {part && SKY[part].shapes.map((s, i) => s.circle ? <circle key={i} cx={s.circle[0]} cy={s.circle[1]} r={s.circle[2]} fill={s.fill} /> : <path key={i} d={s.d} fill={s.fill} />)}
        </g>
      </svg>
      <div className="min-w-0 flex-1">
        <h1 className={`break-words font-bold leading-[1.1] tracking-tight ${hello.length > 18 ? 'text-2xl' : 'text-[28px] min-[380px]:text-[32px]'}`}>{hello}</h1>
        <p className="mt-2 min-h-[44px] text-base leading-snug text-violet-100">{done ? dayLine(done) : ''}</p>
      </div>
    </div>
  )
}
