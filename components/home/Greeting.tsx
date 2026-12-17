'use client'

import { useEffect, useState } from 'react'
import { appLocale } from '@/lib/i18n'
import { helloTo, partOfDay } from '@/lib/home/greeting'

// "Hello, Sam" and the date, beside the profile picture in the top bar of Home
export default function Greeting({ name }: { name: string | null | undefined }) {
  // Read in the browser only: the server's clock is not the visitor's
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  // Nothing until the name is known, so it doesn't jump
  const hello = now && name !== undefined ? helloTo(name, partOfDay(now.getHours())) : ' '

  return (
    <div className="min-w-0 flex-1 text-white">
      <h1 className={`line-clamp-3 break-words font-bold leading-tight tracking-tight ${hello.length > 15 ? 'text-lg' : 'text-2xl max-[359px]:text-lg'}`}>{hello}</h1>
      <p className="truncate text-[15px] text-violet-200">{now ? now.toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' }) : ' '}</p>
    </div>
  )
}
