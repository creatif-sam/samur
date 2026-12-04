'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from '@/contexts/TranslationContext'
import { Check, Copy, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { availabilityMessage, DEFAULT_AVAILABILITY, weekAvailability, type AvailabilityOptions } from '@/lib/planner/availability'
import { formatMinutes, parseMinutes, type PlannerTask } from '@/lib/planner/tasks'

const STORE = 'planner-availability-options:v1'
const SLOTS = [30, 60, 120]

// The week's free time as a message: choose the hours to offer, the shortest slot and
// whether weekends count, see the message, then share it or copy it.
export default function ShareAvailability({ days, weekLabel, onClose }: {
  days: { day: string; tasks: Pick<PlannerTask, 'start' | 'end'>[] }[]
  weekLabel: string
  onClose: () => void
}) {
  const { tr } = useTranslation()
  const [opts, setOpts] = useState<AvailabilityOptions>(DEFAULT_AVAILABILITY)
  const [copied, setCopied] = useState(false)

  // The last choices, remembered on this device
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved && typeof saved.from === 'number' && typeof saved.to === 'number') setOpts({ ...DEFAULT_AVAILABILITY, ...saved })
    } catch { /* storage unavailable */ }
  }, [])
  const update = (patch: Partial<AvailabilityOptions>) => {
    const next = { ...opts, ...patch }
    setOpts(next)
    try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* storage unavailable */ }
  }

  const valid = opts.to > opts.from
  const result = useMemo(() => (valid ? weekAvailability(days, opts) : []), [days, opts, valid])
  const message = useMemo(() => availabilityMessage(result, weekLabel), [result, weekLabel])
  const freeDays = result.filter(d => d.blocks.length > 0).length

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ text: message }); return } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
    await copy()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
      toast.success(tr('Copied. Paste it in a message.'))
    } catch {
      toast.error(tr('Couldn\'t copy it'))
    }
  }

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-bold transition ${on ? 'bg-violet-600 text-white' : 'bg-muted text-muted-foreground'}`

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        onClick={e => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-background shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1rem)' }}
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <div>
            <h3 className="text-base font-black">{tr('Share my availability')}</h3>
            <p className="text-xs text-muted-foreground">{weekLabel}</p>
          </div>
          <button onClick={onClose} aria-label={tr('Close')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 pb-3">
          {/* Hours to offer */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('Hours to offer')}</p>
            <div className="flex items-center gap-2">
              <input type="time" value={formatMinutes(opts.from)} step={900} aria-label={tr('From')}
                onChange={e => e.target.value && update({ from: parseMinutes(e.target.value) })}
                className="rounded-xl border bg-muted/30 px-3 py-2 text-[16px] tabular-nums" />
              <span className="text-sm text-muted-foreground">{tr('to')}</span>
              <input type="time" value={formatMinutes(opts.to)} step={900} aria-label={tr('To')}
                onChange={e => e.target.value && update({ to: parseMinutes(e.target.value) })}
                className="rounded-xl border bg-muted/30 px-3 py-2 text-[16px] tabular-nums" />
            </div>
            {!valid && <p className="text-xs text-red-600">{tr('The end has to be after the start.')}</p>}
          </div>

          {/* Shortest slot and weekends */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{tr('Shortest slot')}</p>
            <div className="flex flex-wrap gap-1.5">
              {SLOTS.map(m => (
                <button key={m} onClick={() => update({ minBlock: m })} aria-pressed={opts.minBlock === m} className={chip(opts.minBlock === m)}>
                  {m < 60 ? tr('{m} min', { m }) : tr('{h} h', { h: m / 60 })}
                </button>
              ))}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3">
            <button type="button" role="switch" aria-checked={opts.weekdaysOnly} onClick={() => update({ weekdaysOnly: !opts.weekdaysOnly })}
              className={`relative h-[22px] w-10 shrink-0 rounded-full transition-colors ${opts.weekdaysOnly ? 'bg-violet-600' : 'bg-muted'}`}>
              <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${opts.weekdaysOnly ? 'translate-x-[18px]' : ''}`} />
            </button>
            <span className="text-sm">{tr('Weekdays only')}</span>
          </label>

          {/* The message */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              {tr('Message')} · {tr('{n} {n:day|days} with free time', { n: freeDays })}
            </p>
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-muted p-3 font-sans text-[13px] leading-relaxed">{message}</pre>
          </div>
        </div>

        <div className="flex gap-2 border-t px-5 pt-3">
          <button onClick={copy} disabled={!valid} className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-3 text-sm font-bold disabled:opacity-50">
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />} {copied ? tr('Copied') : tr('Copy')}
          </button>
          <button onClick={share} disabled={!valid} className="flex flex-[2] items-center justify-center gap-1.5 rounded-2xl bg-violet-600 py-3 text-sm font-bold text-white disabled:opacity-50">
            <Share2 className="h-4 w-4" /> {tr('Share')}
          </button>
        </div>
      </div>
    </div>
  )
}
