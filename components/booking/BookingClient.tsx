'use client'

import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, CalendarCheck, CalendarPlus, ChevronLeft, ChevronRight, Clock, Globe, Loader2, MapPin, Phone, Video } from 'lucide-react'
import { localeFor, translate, VISITOR_LANGUAGE_COOKIE, type Language, type Vars } from '@/lib/i18n'
import { slotsByDay, utcToZoned } from '@/lib/booking/slots'
import { bookingIcs } from '@/lib/booking/ics'
import { calendarLocation, videoProvider, type LocationType, type MeetingPlace } from '@/lib/booking/location'

// The visitor's side of a booking page: how long they need, a month calendar of
// the days with free times, the times on the chosen day, then a short form.
// Everything shows in the visitor's own time zone and language (English or French,
// from their browser, with a switch); the server only ever deals in exact instants.

interface Props {
  slug: string
  lang: Language
  host: { name: string; avatar: string | null }
  title: string
  intro: string
  durations: number[]                       // the lengths they can pick, shortest first
  duration: number                          // the one picked to start with
  initialSlots: Record<number, string[]>    // free start times for each length
  // Where they meet, as the page shows it: the video service, or the address.
  // A video link itself is only given once they have booked.
  place: { type: LocationType; label: string }
}

interface Booked { id: string; start_at: string; end_at: string; manage_url: string; emailed: boolean; location?: MeetingPlace }

type Step = 'pick' | 'form' | 'done'

// The browser's zone; null while rendering on the server, so nothing is shown in the wrong zone
const noSubscribe = () => () => {}
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

const monthOf = (day: string) => day.slice(0, 7)
const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const noonUtc = (day: string) => new Date(`${day}T12:00:00Z`)
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// "30 min", "1 h", "1 h 30 min"
export function lengthLabel(minutes: number, t: (text: string, vars?: Vars) => string) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return t('{n} min', { n: m })
  return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h })
}

export function BookingClient({ slug, lang: initialLang, host, title, intro, durations, duration: initialDuration, initialSlots, place }: Props) {
  const [lang, setLang] = useState(initialLang)
  const t = (text: string, vars?: Vars) => translate(lang, text, vars)
  const locale = localeFor(lang)
  const zone = useSyncExternalStore(noSubscribe, browserZone, () => null)

  const [slotsByLength, setSlotsByLength] = useState(initialSlots)
  const [duration, setDuration] = useState(initialDuration)
  const slots = useMemo(() => slotsByLength[duration] ?? [], [slotsByLength, duration])
  const [month, setMonth] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [step, setStep] = useState<Step>('pick')
  const [form, setForm] = useState({ name: '', email: '', phone: '', note: '', website: '' })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [booked, setBooked] = useState<Booked | null>(null)
  const timesRef = useRef<HTMLDivElement>(null)

  const byDay = useMemo(() => (zone ? slotsByDay(slots, zone) : new Map<string, string[]>()), [slots, zone])
  const today = zone ? utcToZoned(new Date(), zone).day : ''
  const firstMonth = monthOf(slots.length && zone ? utcToZoned(new Date(slots[0]), zone).day : today || '2000-01')
  const lastMonth = slots.length && zone ? monthOf(utcToZoned(new Date(slots[slots.length - 1]), zone).day) : firstMonth
  const shown = month ?? firstMonth

  const heading = title || t('Book a time with {name}', { name: host.name })
  const what = title || t('Meeting with {name}', { name: host.name })
  const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(locale, { timeZone: zone ?? 'UTC', hour: '2-digit', minute: '2-digit' })
  const dayLabel = (key: string) => capital(noonUtc(key).toLocaleDateString(locale, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }))
  const zoneLabel = (zone ?? '').replace(/_/g, ' ')

  async function refreshSlots() {
    try {
      const res = await fetch(`/api/book/${slug}`, { cache: 'no-store' })
      if (res.ok) setSlotsByLength(((await res.json()) as { slots: Record<number, string[]> }).slots)
    } catch { /* keep what we have */ }
  }

  // Their pick stays for the next visit, and the server renders the page in it
  function pickLanguage(next: Language) {
    setLang(next)
    document.documentElement.lang = next
    document.cookie = `${VISITOR_LANGUAGE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  }

  function pickLength(minutes: number) {
    setDuration(minutes)
    setError('')
    // Keep the day when it still has a time that fits
    if (day && zone && !slotsByDay(slotsByLength[minutes] ?? [], zone).has(day)) setDay(null)
  }

  function pickDay(key: string) {
    setDay(key)
    setError('')
    if (window.innerWidth < 768) setTimeout(() => timesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  function pickTime(iso: string) {
    setChosen(iso)
    setError('')
    setStep('form')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!chosen || !zone || sending) return
    setSending(true)
    setError('')
    try {
      const res = await fetch(`/api/book/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, start: chosen, duration, timezone: zone, lang }),
      })
      if (res.ok) {
        setBooked(((await res.json()) as { booking: Booked }).booking)
        setStep('done')
        return
      }
      if (res.status === 409) {
        setError(t('Someone just took this time. Pick another one.'))
        setStep('pick')
        setChosen(null)
        await refreshSlots()
      } else if (res.status === 429) {
        setError(t('You already have 3 upcoming bookings with {name}. Cancel one to book another.', { name: host.name }))
      } else if (res.status === 400) {
        const reason = ((await res.json().catch(() => ({}))) as { error?: string }).error
        setError(reason === 'phone'
          ? t('Check your phone number, with the country code (like +233…).')
          : t('Check your name and email address.'))
      } else if (res.status === 404) {
        setError(t('This booking page is not available'))
      } else {
        setError(t('Could not book this time. Try again in a moment.'))
      }
    } catch {
      setError(t('Could not book this time. Check your connection and try again.'))
    } finally {
      setSending(false)
    }
  }

  function downloadIcs() {
    if (!booked) return
    const where = booked.location ?? { type: 'none', value: '' }
    const description = [form.note, where.type === 'video' ? where.value : ''].filter(Boolean).join('\n\n')
    const file = bookingIcs(booked, what, description, false, calendarLocation(where, form.phone))
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'booking.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const whenLine = (iso: string, end = new Date(new Date(iso).getTime() + duration * 60000).toISOString()) => {
    return `${dayLabel(utcToZoned(new Date(iso), zone ?? 'UTC').day)} · ${timeLabel(iso)} – ${timeLabel(end)}`
  }

  return (
    <main className="min-h-screen bg-[#F7F5FB] dark:bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-[2rem] bg-background shadow-xl">
        {/* Who and what */}
        <header className="relative bg-gradient-to-br from-violet-600 to-indigo-700 px-6 py-7 text-white">
          {/* English or French */}
          <div className="absolute right-4 top-4 flex rounded-full bg-white/15 p-0.5 text-[11px] font-bold" role="group" aria-label={t('Language')}>
            {(['en', 'fr'] as const).map(l => (
              <button key={l} type="button" onClick={() => pickLanguage(l)} aria-pressed={lang === l} lang={l}
                className={`rounded-full px-2.5 py-1 transition-colors ${lang === l ? 'bg-white text-violet-700' : 'text-white/85 hover:text-white'}`}>
                {l === 'en' ? 'EN' : 'FR'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 pr-20">
            {host.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={host.avatar} alt="" className="h-16 w-16 shrink-0 rounded-full border-[3px] border-white/80 object-cover" />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[3px] border-white/80 bg-white/15 text-2xl font-bold">
                {(host.name || '?')[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white/80 truncate">{host.name}</p>
              <h1 className="text-xl sm:text-2xl font-bold leading-tight break-words">{heading}</h1>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><Clock className="h-3.5 w-3.5" />{durations.length > 1 && step === 'pick' ? durations.map(d => lengthLabel(d, t)).join(' · ') : lengthLabel(duration, t)}</span>
            {place.type !== 'none' && (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <PlaceIcon type={place.type} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{place.type === 'phone' ? t('Phone call') : place.type === 'video' ? t(place.label) : place.label}</span>
              </span>
            )}
            {zone && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><Globe className="h-3.5 w-3.5" />{zoneLabel}</span>}
          </div>
          {intro && step === 'pick' && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/90">{intro}</p>}
        </header>

        {!zone ? (
          <div className="flex h-72 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-violet-500" /></div>
        ) : step === 'done' && booked ? (
          <section className="px-6 py-10 text-center">
            <CalendarCheck className="mx-auto h-12 w-12 text-emerald-500" />
            <h2 className="mt-3 text-xl font-bold">{t('You are booked')}</h2>
            <p className="mt-2 text-sm font-semibold">{whenLine(booked.start_at, booked.end_at)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t('Times in {zone}', { zone: zoneLabel })}</p>
            <WhereBox place={booked.location ?? { type: place.type, value: place.type === 'in_person' ? place.label : '' }} phone={form.phone} host={host.name} t={t} />
            <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
              {booked.emailed
                ? t('We sent the details to {email}, with a link to cancel if your plans change.', { email: form.email })
                : t('Keep the link below: it lets you cancel if your plans change.')}
            </p>
            <div className="mx-auto mt-6 flex max-w-xs flex-col gap-2.5">
              <button type="button" onClick={downloadIcs}
                className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700">
                <CalendarPlus className="h-4 w-4" />{t('Add to my calendar')}
              </button>
              <a href={booked.manage_url}
                className="flex h-12 items-center justify-center rounded-2xl border border-border text-sm font-semibold hover:border-violet-400">
                {t('Manage or cancel')}
              </a>
            </div>
          </section>
        ) : step === 'form' && chosen ? (
          <section className="px-5 py-6 sm:px-8">
            <button type="button" onClick={() => { setStep('pick'); setError('') }}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600 dark:text-violet-300">
              <ArrowLeft className="h-4 w-4" />{t('Back')}
            </button>
            <div className="mt-4 rounded-2xl bg-violet-50 px-4 py-3 dark:bg-violet-950/40">
              <p className="text-sm font-bold">{whenLine(chosen)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{lengthLabel(duration, t)} · {zoneLabel}</p>
              {place.type !== 'none' && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200">
                  <PlaceIcon type={place.type} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-pre-line break-words">
                    {place.type === 'phone' ? t('{name} will call you', { name: host.name }) : place.type === 'video' ? t(place.label) : place.label}
                  </span>
                </p>
              )}
            </div>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <Field label={t('Your name')}>
                <input required maxLength={120} autoComplete="name" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={inputClass} />
              </Field>
              <Field label={t('Your email')}>
                <input required type="email" maxLength={254} autoComplete="email" value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputClass} />
              </Field>
              {place.type === 'phone' && (
                <Field label={t('Your phone number')} hint={t('{name} will call you on this number. Add your country code.', { name: host.name })}>
                  <input required type="tel" inputMode="tel" maxLength={40} autoComplete="tel" placeholder="+233 …" value={form.phone}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className={inputClass} />
                </Field>
              )}
              <Field label={t('Anything to share before we meet? (optional)')}>
                <textarea rows={3} maxLength={1000} value={form.note}
                  onChange={e => setForm(f => ({ ...f, note: e.target.value }))} className={`${inputClass} h-auto py-2.5 resize-none`} />
              </Field>
              {/* Only robots fill this in */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website}
                onChange={e => setForm(f => ({ ...f, website: e.target.value }))} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
              {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
              <button type="submit" disabled={sending}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-60">
                {sending && <Loader2 className="h-4 w-4 animate-spin" />}{t('Confirm booking')}
              </button>
            </form>
          </section>
        ) : (
          <section className="grid gap-6 px-4 py-6 sm:px-6 md:grid-cols-[1fr_240px]">
            <div>
              {durations.length > 1 && (
                <div className="mb-5">
                  <p className="mb-2 text-sm font-bold">{t('How long do you need?')}</p>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('How long do you need?')}>
                    {durations.map(d => (
                      <button key={d} type="button" role="radio" aria-checked={duration === d} onClick={() => pickLength(d)}
                        className={`h-10 rounded-full px-4 text-sm font-bold transition-colors ${duration === d
                          ? 'bg-violet-600 text-white'
                          : 'border border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-200 dark:hover:bg-violet-950/50'}`}>
                        {lengthLabel(d, t)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
              <Calendar
                month={shown} lang={lang} locale={locale} today={today} byDay={byDay} selected={day}
                canBack={shown > monthOf(today)} canForward={shown < lastMonth}
                onMonth={by => setMonth(shiftMonth(shown, by))} onPick={pickDay}
                labels={{ previous: t('Previous month'), next: t('Next month') }}
              />
              {slots.length === 0 && (
                <p className="mt-4 text-center text-sm text-muted-foreground">{t('No free times right now. Check back soon.')}</p>
              )}
            </div>
            <div ref={timesRef} className="scroll-mt-4">
              {day ? (
                <>
                  <p className="mb-3 text-sm font-bold">{dayLabel(day)}</p>
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-1 md:max-h-[22rem] md:overflow-y-auto md:pr-1">
                    {(byDay.get(day) ?? []).map(iso => (
                      <button key={iso} type="button" onClick={() => pickTime(iso)}
                        className="h-11 rounded-xl border border-violet-300 text-sm font-semibold text-violet-700 transition-colors hover:bg-violet-600 hover:text-white dark:border-violet-700 dark:text-violet-200">
                        {timeLabel(iso)}
                      </button>
                    ))}
                  </div>
                </>
              ) : slots.length > 0 ? (
                <p className="text-sm text-muted-foreground md:pt-12 md:text-center">{t('Pick a day to see the free times.')}</p>
              ) : null}
            </div>
          </section>
        )}

        <p className="pb-5 text-center text-[11px] text-muted-foreground">{t('Shared with Mastery')}</p>
      </div>
    </main>
  )
}

const inputClass = 'block h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20'

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  )
}

function PlaceIcon({ type, className }: { type: LocationType; className?: string }) {
  if (type === 'video') return <Video className={className} />
  if (type === 'phone') return <Phone className={className} />
  return <MapPin className={className} />
}

// Where they meet, once booked: the link to join, who calls whom, or the address
function WhereBox({ place, phone, host, t }: { place: MeetingPlace; phone: string; host: string; t: (text: string, vars?: Vars) => string }) {
  return (
    <div className="mx-auto mt-5 max-w-sm rounded-2xl bg-violet-50 px-4 py-3 text-sm dark:bg-violet-950/40">
      <p className="flex items-center justify-center gap-1.5 font-bold">
        {place.type !== 'none' && <PlaceIcon type={place.type} className="h-4 w-4 text-violet-600 dark:text-violet-300" />}
        {place.type === 'video' ? t(videoProvider(place.value)) : place.type === 'phone' ? t('Phone call') : place.type === 'in_person' ? t('In person') : t('Where')}
      </p>
      {place.type === 'video' && (
        <a href={place.value} target="_blank" rel="noreferrer"
          className="mt-2 inline-flex h-10 items-center justify-center rounded-xl bg-violet-600 px-4 text-sm font-bold text-white hover:bg-violet-700">
          {t('Join the call')}
        </a>
      )}
      {place.type === 'video' && <p className="mt-1.5 break-all text-xs text-muted-foreground">{place.value.replace(/^https?:\/\//, '')}</p>}
      {place.type === 'phone' && <p className="mt-1 text-muted-foreground">{t('{name} will call you on {phone}', { name: host, phone })}</p>}
      {place.type === 'in_person' && <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">{place.value}</p>}
      {place.type === 'none' && <p className="mt-1 text-muted-foreground">{t('{name} will tell you where to meet.', { name: host })}</p>}
    </div>
  )
}

function Calendar({ month, lang, locale, today, byDay, selected, canBack, canForward, onMonth, onPick, labels }: {
  month: string
  lang: Language
  locale: string | undefined
  today: string
  byDay: Map<string, string[]>
  selected: string | null
  canBack: boolean
  canForward: boolean
  onMonth: (by: number) => void
  onPick: (day: string) => void
  labels: { previous: string; next: string }
}) {
  const [y, m] = month.split('-').map(Number)
  const weekStart = lang === 'fr' ? 1 : 0
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() - weekStart + 7) % 7
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ]
  // 4 January 2026 was a Sunday
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(2026, 0, 4 + weekStart + i)).toLocaleDateString(locale, { timeZone: 'UTC', weekday: 'short' }))
  const title = capital(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { timeZone: 'UTC', month: 'long', year: 'numeric' }))

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-base font-bold">{title}</p>
        <div className="flex gap-1">
          <button type="button" aria-label={labels.previous} disabled={!canBack} onClick={() => onMonth(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" aria-label={labels.next} disabled={!canForward} onClick={() => onMonth(1)}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {weekdays.map(w => <span key={w} className="pb-1 text-[11px] font-semibold uppercase text-muted-foreground">{w.replace('.', '')}</span>)}
        {cells.map((key, i) => {
          if (!key) return <span key={`blank-${i}`} />
          const free = byDay.has(key)
          const isSelected = key === selected
          return (
            <span key={key} className="flex justify-center">
              <button type="button" disabled={!free} onClick={() => onPick(key)}
                aria-pressed={isSelected}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm transition-colors ${
                  isSelected ? 'bg-violet-600 font-bold text-white'
                    : free ? 'bg-violet-50 font-bold text-violet-700 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-200'
                      : 'text-muted-foreground/50'}`}>
                {Number(key.slice(8))}
                {key === today && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-white' : 'bg-violet-500'}`} />}
              </button>
            </span>
          )
        })}
      </div>
    </div>
  )
}
