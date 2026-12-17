'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { playChime, unlockChime } from '@/lib/prayer/chime'
import { ENOUGH_SECONDS, FIRST_MINUTES, runningFirstPrayer, startFirstPrayer } from '@/lib/prayer/first'
import { clearGuided, elapsedMs, formatClock, MIN_SAVE_SECONDS, prayedSeconds, saveGuided, totalSeconds, type GuidedState } from '@/lib/prayer/session'

type WakeLockNav = Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }

const GOLD = 'h-14 w-full rounded-2xl bg-[#f5c451] text-[17px] font-bold text-[#241a05] active:scale-[0.98] transition'
const QUIET = 'h-11 w-full text-[15px] font-medium text-white'

const CHAIR = 'M8 328L0 232h14l9 96M8 328h62M8 328l-6 76M70 328l6 76M3 262h14M5 292h14'

// Two chairs and an open Bible. `light` (0 to 1) turns the lamp on and warms the room.
function Room({ light }: { light: number }) {
  const warm = { opacity: light, transition: 'opacity 700ms linear' }
  return (
    <svg viewBox="0 0 390 470" preserveAspectRatio="xMidYMax meet" className="block h-full w-full overflow-visible" aria-hidden>
      <path d="M-3000-3000h6390v3470h-6390z" fill="#1c2740" />
      <path d="M-3000 396h6390v80h-6390z" fill="#141c30" />
      <g style={warm}>
        <path d="M-3000-3000h6390v3470h-6390z" fill="#6b3f22" />
        <path d="M-3000 396h6390v80h-6390z" fill="#4a2a16" />
        <path d="M195 128L40 470h310z" fill="#a8672f" />
      </g>
      <path d="M195-3000V96" stroke="#0d1322" strokeWidth="5" />
      <path d="M158 128c0-24 14-38 37-38s37 14 37 38z" fill="#e8ecf5" />
      <circle cx="195" cy="134" r="15" fill="#ffd773" style={warm} />
      <g fill="none" stroke="#c9d1e3" strokeWidth="8" strokeLinecap="round"><path d="M195 344v58M172 404h46M146 342h98" /></g>
      <path d="M195 334c-10-8-22-10-36-8v-14c14-2 26 0 36 8 10-8 22-10 36-8v14c-14-2-26 0-36 8z" fill="#fff" />
      <g fill="none" stroke="#f5c451" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d={CHAIR} transform="translate(44 0)" />
        <path d={CHAIR} transform="translate(346 0) scale(-1 1)" />
      </g>
    </svg>
  )
}

// Shown before writing a meditation on a day without prayer. It can always be skipped.
export default function PrayFirst({ userId, onWrite, onClose }: { userId: string; onWrite: () => void; onClose: () => void }) {
  const { tr } = useTranslation()
  const [minutes, setMinutes] = useState(FIRST_MINUTES[0])
  const [prayer, setPrayer] = useState<GuidedState | null>(runningFirstPrayer)
  const [done, setDone] = useState(false)
  const [early, setEarly] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const finishing = useRef(false)
  const dialog = useRef<HTMLDivElement>(null)

  const total = prayer ? totalSeconds(prayer.segments) : 0
  const spent = prayer ? Math.min(total, elapsedMs(prayer, now) / 1000) : 0
  const praying = !!prayer && !done

  useEffect(() => { dialog.current?.focus() }, [])

  // The time comes from the clock, so it still counts while the screen is off
  useEffect(() => {
    if (!praying) return
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 500)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [praying])

  // Keep the screen awake while praying (asked again when you come back to the app)
  useEffect(() => {
    if (!praying) return
    let lock: { release: () => Promise<void> } | null = null
    let over = false
    const request = async () => {
      try {
        const nav = navigator as WakeLockNav
        if (!nav.wakeLock || document.visibilityState !== 'visible') return
        lock = await nav.wakeLock.request('screen')
        if (over) void lock.release()
      } catch {}
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => { over = true; document.removeEventListener('visibilitychange', request); lock?.release().catch(() => {}) }
  }, [praying])

  function start() {
    unlockChime()
    const state = startFirstPrayer(tr('Open my eyes'), minutes)
    saveGuided(state)
    setNow(Date.now())
    setPrayer(state)
  }

  const finish = useCallback(async () => {
    if (!prayer || finishing.current) return
    finishing.current = true
    const end = Date.now()
    const seconds = prayedSeconds(prayer, end)
    clearGuided()
    if (seconds < MIN_SAVE_SECONDS) { onWrite(); return } // too short to count as a prayer
    setDone(true)
    playChime()
    const { error } = await createClient().from('prayer_sessions').insert({
      user_id: userId,
      date: prayer.date,
      duration_seconds: seconds,
      completed: true,
      completed_at: new Date(end).toISOString(),
    })
    if (error) { toast.error(tr('Couldn\'t save this session to your calendar.')); return }
    // Same partner note as the prayer timer (the server sends it once a day)
    fetch('/api/prayer/partner-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: prayer.date }),
    }).catch(() => {})
  }, [prayer, userId, onWrite, tr])

  useEffect(() => {
    if (praying && spent >= total) void finish()
  }, [praying, spent, total, finish])

  const stop = () => (spent >= ENOUGH_SECONDS ? void finish() : setEarly(true))
  const light = done ? 1 : praying ? 0.2 + 0.8 * (spent / total) : 0

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pray-first-title"
      onKeyDown={e => { if (e.key === 'Escape' && !praying) (done ? onWrite : onClose)() }}
      className="fixed inset-0 z-[100] !m-0 flex flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#1c2740] text-white outline-none"
    >
      <div className="relative min-h-[190px] flex-1 basis-0 overflow-hidden">
        <div className="absolute inset-0"><Room light={light} /></div>
        {!prayer && (
          <button onClick={onWrite} className="absolute right-4 h-11 rounded-full bg-black/35 px-[18px] text-[15px] font-semibold text-white" style={{ top: 'calc(env(safe-area-inset-top) + 16px)' }}>
            {tr('Skip to writing')}
          </button>
        )}
      </div>

      <div className="relative shrink-0 bg-[#141c30]">
        <div className="absolute inset-0 bg-[#3a2113]" style={{ opacity: light, transition: 'opacity 700ms linear' }} aria-hidden />
        <div className="relative mx-auto flex min-h-[392px] w-full max-w-md flex-col justify-between gap-5 px-6 pt-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
          {done ? (
            <>
              <div className="space-y-3" aria-live="polite">
                <h2 id="pray-first-title" className="text-balance text-[30px] font-bold leading-[1.15] tracking-tight">{tr('Now write what He showed you')}</h2>
                <p className="text-[17px] leading-normal text-[#f3e3d4]">{tr('May God give you “the spirit of wisdom and revelation in the knowledge of him.” Ephesians 1:17')}</p>
              </div>
              <button onClick={onWrite} className={GOLD}>{tr('Write your meditation')}</button>
            </>
          ) : prayer ? (
            <>
              <div className="space-y-5">
                <h2 id="pray-first-title" className="sr-only">{tr('Prayer')}</h2>
                <p role="timer" className="text-[64px] font-semibold leading-none tracking-tighter tabular-nums">{formatClock(total - spent)}</p>
                {early
                  ? <p className="text-balance text-[22px] font-semibold leading-snug">{tr('Can you stay for the full 5 minutes?')}</p>
                  : <div className="space-y-3">
                      <p className="font-serif text-[22px] leading-[1.4]">{tr('“Open thou mine eyes, that I may behold wondrous things out of thy law.”')}</p>
                      <p className="text-[15px] font-semibold text-[#f5c451]">{tr('Psalm 119:18')}</p>
                    </div>}
              </div>
              {early ? (
                <div className="space-y-2.5">
                  <button onClick={() => setEarly(false)} className={GOLD}>{tr('Keep praying')}</button>
                  <button onClick={() => void finish()} className={QUIET}>{tr('Finish now')}</button>
                </div>
              ) : (
                <button onClick={stop} className={QUIET}>{tr('I\'m done praying')}</button>
              )}
            </>
          ) : (
            <>
              <div className="space-y-2.5">
                <h2 id="pray-first-title" className="text-balance text-[30px] font-bold leading-[1.15] tracking-tight">{tr('Sit with Him first')}</h2>
                <p className="text-pretty text-[17px] leading-normal">{tr('You can read every word on this page and still miss what God is saying.')}</p>
                <p className="text-pretty text-[17px] leading-normal text-[#d5dcec]">{tr('You haven\'t prayed today. You came to write about God. Give Him at least 5 minutes before you do.')}</p>
              </div>
              <div className="space-y-2.5">
                <div role="group" aria-label={tr('How long to pray')} className="flex gap-2">
                  {FIRST_MINUTES.map(m => (
                    <button
                      key={m}
                      onClick={() => setMinutes(m)}
                      aria-pressed={m === minutes}
                      className={`h-11 flex-1 rounded-xl border-[1.5px] text-[15px] font-semibold ${m === minutes ? 'border-white bg-white text-[#141c30]' : 'border-white/35 text-white'}`}
                    >
                      {tr('{m} min', { m })}
                    </button>
                  ))}
                </div>
                <button onClick={start} className={GOLD}>{tr('Sit and pray {minutes} minutes', { minutes })}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
