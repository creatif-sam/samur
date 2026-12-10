'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, Check, Copy, ExternalLink, Loader2, Phone, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useTranslation } from '@/contexts/TranslationContext'
import { HelpTip } from '@/components/ui/help-tip'
import { formatMinutes, parseMinutes } from '@/lib/planner/tasks'
import {
  BUFFERS, DEFAULT_BOOKING, DURATIONS, HORIZONS, NOTICES, isSlug, offeredDurations, slugify, validZone,
  type BookingSettings as Settings,
} from '@/lib/booking/slots'
import { LOCATION_TYPES, cleanPlace, type LocationType } from '@/lib/booking/location'

// The host's booking page: switch it on, choose the link, the lengths of a meeting,
// where you meet, the hours and days to offer, then share the link. Below, the bookings to come,
// each with a way to cancel it (the guest gets an email).

interface Upcoming { id: string; start_at: string; end_at: string; guest_name: string; guest_email: string; guest_phone?: string; note: string }

// The settings out of a saved row (which also has user_id and dates)
const KEYS = [...Object.keys(DEFAULT_BOOKING), 'slug'] as (keyof Settings)[]
function fromRow(row: Record<string, unknown>): Settings {
  const out: Record<string, unknown> = { ...DEFAULT_BOOKING }
  for (const k of KEYS) if (row[k] !== undefined && row[k] !== null) out[k] = row[k]
  const settings = out as unknown as Settings
  const durations = offeredDurations(settings)
  return { ...settings, durations, duration_minutes: durations[0] }
}
const WEEK = [1, 2, 3, 4, 5, 6, 0] // Monday first
const missingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || /schema cache|does not exist/i.test(e.message ?? ''))

export default function BookingSettings({ userId, myName, onClose }: { userId: string; myName: string | null; onClose: () => void }) {
  const { tr, locale } = useTranslation()
  const supabase = useMemo(() => createClient(), [])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saved, setSaved] = useState<Settings | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [saving, setSaving] = useState(false)
  const [slugError, setSlugError] = useState('')
  const [upcoming, setUpcoming] = useState<Upcoming[]>([])
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [placeError, setPlaceError] = useState('')
  // What was typed for each place, so switching between them loses nothing
  const placeDrafts = useRef<Partial<Record<LocationType, string>>>({})

  useEffect(() => {
    let live = true
    ;(async () => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const [{ data, error }, list] = await Promise.all([
        supabase.from('booking_pages').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('bookings').select('*')
          .eq('host_id', userId).eq('status', 'confirmed').gte('end_at', new Date().toISOString())
          .order('start_at').limit(50),
      ])
      if (!live) return
      if (missingTable(error)) { setUnavailable(true); return }
      if (error) toast.error(tr('Couldn\'t load your booking page'))
      const row = data as Record<string, unknown> | null
      const start: Settings = row
        ? fromRow(row)
        : { ...DEFAULT_BOOKING, slug: slugify(myName || 'my-page'), timezone: zone }
      setSettings(start)
      setSaved(row ? start : null)
      setUpcoming((list.data ?? []) as Upcoming[])
    })()
    return () => { live = false }
  }, [supabase, userId, myName]) // eslint-disable-line react-hooks/exhaustive-deps

  const link = saved?.enabled && typeof window !== 'undefined' ? `${window.location.origin}/book/${saved.slug}` : null
  const dirty = !!settings && JSON.stringify(settings) !== JSON.stringify(saved)
  const timesValid = !!settings && settings.to_minutes - settings.from_minutes >= settings.duration_minutes
  // Lengths a visitor can pick; the shortest is shown first, and one always stays
  const toggleLength = (m: number) => {
    if (!settings) return
    const next = settings.durations.includes(m)
      ? settings.durations.filter(x => x !== m)
      : [...settings.durations, m].sort((a, b) => a - b)
    if (next.length) update({ durations: next, duration_minutes: next[0] })
  }
  const pickPlace = (type: LocationType) => {
    if (!settings) return
    placeDrafts.current[settings.location_type] = settings.location_value
    update({ location_type: type, location_value: placeDrafts.current[type] ?? '' })
    setPlaceError('')
  }
  const update = (patch: Partial<Settings>) => {
    setSettings(s => (s ? { ...s, ...patch } : s))
    if ('slug' in patch) setSlugError('')
  }

  async function save() {
    if (!settings || saving) return
    const slug = settings.slug.trim().toLowerCase()
    if (!isSlug(slug)) { setSlugError(tr('Use 3 to 40 letters, numbers or dashes.')); return }
    if (!timesValid) return
    if (settings.weekdays.length === 0) { toast.error(tr('Pick at least one day.')); return }
    const place = cleanPlace(settings.location_type, settings.location_value)
    if (!place) {
      setPlaceError(settings.location_type === 'video' ? tr('Paste the link to your video call, like https://meet.google.com/…') : tr('Add the address.'))
      return
    }
    setSaving(true)
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const next: Settings = {
      ...settings,
      slug,
      title: settings.title.trim().slice(0, 120),
      intro: settings.intro.trim().slice(0, 1000),
      location_type: place.type,
      location_value: place.value,
      timezone: zone && validZone(zone) ? zone : settings.timezone,
    }
    const { error } = await supabase.from('booking_pages')
      .upsert({ user_id: userId, ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) {
      if (error.code === '23505') setSlugError(tr('This link is taken. Try another one.'))
      else toast.error(tr('Couldn\'t save your booking page'))
      return
    }
    setSettings(next)
    setSaved(next)
    toast.success(next.enabled ? tr('Your booking page is live') : tr('Saved'))
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error(tr('Couldn\'t copy it'))
    }
  }
  async function share() {
    if (!link) return
    if (navigator.share) {
      try { await navigator.share({ title: saved?.title || tr('Book a time with me'), url: link }); return } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
    await copy()
  }

  async function cancel(b: Upcoming) {
    if (!confirm(tr('Cancel the booking with {name}? They get an email.', { name: b.guest_name }))) return
    setCancelling(b.id)
    try {
      const res = await fetch('/api/booking-page/cancel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.id }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setUpcoming(list => list.filter(x => x.id !== b.id))
      toast.success(tr('Booking cancelled'))
    } catch {
      toast.error(tr('Couldn\'t cancel it. Try again.'))
    } finally {
      setCancelling(null)
    }
  }

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-bold transition ${on ? 'bg-violet-600 text-white' : 'bg-muted text-muted-foreground'}`
  const minutes = (m: number) => (m < 60 || m % 60 ? tr('{m} min', { m }) : tr('{h} h', { h: m / 60 }))
  const label = 'text-[10px] font-black uppercase tracking-widest text-muted-foreground'
  const when = (b: Upcoming) => {
    const s = new Date(b.start_at)
    const day = s.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
    const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    return `${day} · ${time(s)} – ${time(new Date(b.end_at))}`
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        onClick={e => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-background shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1rem)' }}
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <div className="flex items-center gap-1">
            <h3 className="text-base font-black">{tr('Booking page')}</h3>
            <HelpTip topic="planner.booking" align="left" />
          </div>
          <button onClick={onClose} aria-label={tr('Close')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        {unavailable ? (
          <p className="px-5 pb-6 text-sm text-muted-foreground">{tr('Booking pages aren\'t set up on the server yet.')}</p>
        ) : !settings ? (
          <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-violet-500" /></div>
        ) : (
          <>
            <div className="space-y-4 overflow-y-auto px-5 pb-3">
              <p className="text-xs text-muted-foreground">{tr('People pick a free time from your planner and book it. You get a notification and an email each time.')}</p>

              {/* On or off */}
              <label className="flex cursor-pointer items-center gap-3">
                <button type="button" role="switch" aria-checked={settings.enabled} onClick={() => update({ enabled: !settings.enabled })}
                  className={`relative h-[22px] w-10 shrink-0 rounded-full transition-colors ${settings.enabled ? 'bg-violet-600' : 'bg-muted'}`}>
                  <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${settings.enabled ? 'translate-x-[18px]' : ''}`} />
                </button>
                <span className="text-sm font-semibold">{tr('Take bookings')}</span>
              </label>

              {/* The link */}
              <div className="space-y-1.5">
                <p className={label}>{tr('Your link')}</p>
                <div className="flex items-center rounded-xl border bg-muted/30 pl-3 text-sm">
                  <span className="shrink-0 text-muted-foreground">/book/</span>
                  <input value={settings.slug} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    onChange={e => update({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                    className="min-w-0 flex-1 bg-transparent py-2 pr-3 text-[16px] outline-none" />
                </div>
                {slugError && <p className="text-xs text-red-600">{slugError}</p>}
              </div>

              {/* What it is */}
              <div className="space-y-1.5">
                <p className={label}>{tr('Title')}</p>
                <input value={settings.title} maxLength={120} placeholder={tr('Book a time with me')}
                  onChange={e => update({ title: e.target.value })}
                  className="w-full rounded-xl border bg-muted/30 px-3 py-2 text-[16px]" />
                <textarea value={settings.intro} maxLength={1000} rows={2} placeholder={tr('A line about what we can talk about (optional)')}
                  onChange={e => update({ intro: e.target.value })}
                  className="w-full resize-none rounded-xl border bg-muted/30 px-3 py-2 text-[16px]" />
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('Lengths people can pick')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {DURATIONS.map(m => (
                    <button key={m} onClick={() => toggleLength(m)} aria-pressed={settings.durations.includes(m)} className={chip(settings.durations.includes(m))}>{minutes(m)}</button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">{tr('Pick one or more. Each visitor chooses the one they need.')}</p>
              </div>

              {/* Where you meet */}
              <div className="space-y-1.5">
                <p className={label}>{tr('Where we meet')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {LOCATION_TYPES.map(type => (
                    <button key={type} onClick={() => pickPlace(type)} aria-pressed={settings.location_type === type} className={chip(settings.location_type === type)}>
                      {type === 'video' ? tr('Video call') : type === 'phone' ? tr('I call them') : type === 'in_person' ? tr('In person') : tr('Decide later')}
                    </button>
                  ))}
                </div>
                {settings.location_type === 'video' && (
                  <input type="url" inputMode="url" value={settings.location_value} maxLength={500} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    placeholder="https://meet.google.com/…" aria-label={tr('Video call link')}
                    onChange={e => { update({ location_value: e.target.value }); setPlaceError('') }}
                    className="w-full rounded-xl border bg-muted/30 px-3 py-2 text-[16px]" />
                )}
                {settings.location_type === 'in_person' && (
                  <textarea value={settings.location_value} maxLength={500} rows={2} placeholder={tr('The address')} aria-label={tr('The address')}
                    onChange={e => { update({ location_value: e.target.value }); setPlaceError('') }}
                    className="w-full resize-none rounded-xl border bg-muted/30 px-3 py-2 text-[16px]" />
                )}
                {placeError && <p className="text-xs text-red-600">{placeError}</p>}
                <p className="text-[11px] text-muted-foreground">
                  {settings.location_type === 'video' ? tr('Your Meet, Zoom or Teams link. People get it once they book.')
                    : settings.location_type === 'phone' ? tr('People give their phone number when they book, and you call them.')
                      : settings.location_type === 'in_person' ? tr('Shown on your public page.')
                        : tr('People see that you will tell them where to meet.')}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('Hours to offer')}</p>
                <div className="flex items-center gap-2">
                  <input type="time" value={formatMinutes(settings.from_minutes)} step={900} aria-label={tr('From')}
                    onChange={e => e.target.value && update({ from_minutes: parseMinutes(e.target.value) })}
                    className="rounded-xl border bg-muted/30 px-3 py-2 text-[16px] tabular-nums" />
                  <span className="text-sm text-muted-foreground">{tr('to')}</span>
                  <input type="time" value={formatMinutes(settings.to_minutes)} step={900} aria-label={tr('To')}
                    onChange={e => e.target.value && update({ to_minutes: parseMinutes(e.target.value) || 1440 })}
                    className="rounded-xl border bg-muted/30 px-3 py-2 text-[16px] tabular-nums" />
                </div>
                {!timesValid && <p className="text-xs text-red-600">{tr('Leave room for at least one meeting between the start and the end.')}</p>}
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('Days')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK.map(d => {
                    const on = settings.weekdays.includes(d)
                    // 4 January 2026 was a Sunday
                    const name = new Date(2026, 0, 4 + d).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')
                    return (
                      <button key={d} aria-pressed={on} className={chip(on)}
                        onClick={() => update({ weekdays: on ? settings.weekdays.filter(x => x !== d) : [...settings.weekdays, d].sort((a, b) => a - b) })}>
                        {name}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('How far ahead')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {HORIZONS.map(n => (
                    <button key={n} onClick={() => update({ days_ahead: n })} aria-pressed={settings.days_ahead === n} className={chip(settings.days_ahead === n)}>{tr('{n} days', { n })}</button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('Book at least')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {NOTICES.map(h => (
                    <button key={h} onClick={() => update({ min_notice_hours: h })} aria-pressed={settings.min_notice_hours === h} className={chip(settings.min_notice_hours === h)}>
                      {h === 0 ? tr('Any time') : tr('{h} h before', { h })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className={label}>{tr('Break around events')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {BUFFERS.map(m => (
                    <button key={m} onClick={() => update({ buffer_minutes: m })} aria-pressed={settings.buffer_minutes === m} className={chip(settings.buffer_minutes === m)}>
                      {m === 0 ? tr('None') : minutes(m)}
                    </button>
                  ))}
                </div>
              </div>

              {/* The public link, once it is live */}
              {link && (
                <div className="space-y-2 rounded-2xl bg-violet-50 p-3 dark:bg-violet-950/40">
                  <p className="break-all text-sm font-semibold text-violet-700 dark:text-violet-200">{link}</p>
                  <div className="flex gap-2">
                    <button onClick={copy} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-background py-2 text-xs font-bold dark:border-violet-800">
                      {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />} {copied ? tr('Copied') : tr('Copy link')}
                    </button>
                    <button onClick={share} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-background py-2 text-xs font-bold dark:border-violet-800">
                      <Share2 className="h-3.5 w-3.5" /> {tr('Share')}
                    </button>
                    <a href={link} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-background py-2 text-xs font-bold dark:border-violet-800">
                      <ExternalLink className="h-3.5 w-3.5" /> {tr('Open')}
                    </a>
                  </div>
                </div>
              )}

              {/* What is booked */}
              <div className="space-y-1.5">
                <p className={label}>{tr('Coming up')} · {upcoming.length}</p>
                {upcoming.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr('No bookings yet.')}</p>
                ) : (
                  <ul className="space-y-2">
                    {upcoming.map(b => (
                      <li key={b.id} className="flex items-start gap-3 rounded-2xl border px-3 py-2.5">
                        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{b.guest_name}</p>
                          <p className="text-xs text-muted-foreground">{when(b)}</p>
                          <a href={`mailto:${b.guest_email}`} className="block truncate text-xs text-violet-600 dark:text-violet-300">{b.guest_email}</a>
                          {b.guest_phone && (
                            <a href={`tel:${b.guest_phone}`} className="flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
                              <Phone className="h-3 w-3" />{b.guest_phone}
                            </a>
                          )}
                          {b.note && <p className="mt-1 whitespace-pre-line text-xs">{b.note}</p>}
                        </div>
                        <button onClick={() => cancel(b)} disabled={cancelling === b.id}
                          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/40">
                          {cancelling === b.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : tr('Cancel')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="border-t px-5 pt-3">
              <button onClick={save} disabled={saving || !dirty || !timesValid}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-violet-600 py-3 text-sm font-bold text-white disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {dirty ? tr('Save') : saved ? tr('Saved') : tr('Save')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
