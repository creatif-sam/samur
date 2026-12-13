'use client'

import { useState, useSyncExternalStore, type FormEvent } from 'react'
import Link from 'next/link'
import { BookOpen, CalendarDays, Check, HeartHandshake, Loader2, Target } from 'lucide-react'
import { translate, VISITOR_LANGUAGE_COOKIE, type Language, type Vars } from '@/lib/i18n'
import { LAUNCH_AT, launchDate } from '@/lib/waitlist'

// The visitor's side of /waitlist: a countdown to the Android and iPhone launch,
// then a name and an email. The web app already works, so the page says so and
// links to it. Shown in English or French, and the visitor can switch.

const launchMs = Date.parse(LAUNCH_AT)

// The clock ticks once a second in the browser only; the server shows dashes, so
// the first paint never disagrees with the server's
function everySecond(onTick: () => void) {
  const id = setInterval(onTick, 1000)
  return () => clearInterval(id)
}
const nowSeconds = () => Math.floor(Date.now() / 1000)
const noClock = () => null

export function WaitlistClient({ initialLang }: { initialLang: Language }) {
  const [lang, setLang] = useState(initialLang)
  const t = (text: string, vars?: Vars) => translate(lang, text, vars)
  const now = useSyncExternalStore(everySecond, nowSeconds, noClock)
  const left = now === null ? null : Math.max(0, Math.floor(launchMs / 1000) - now)
  const launched = left === 0

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [joined, setJoined] = useState('')

  // Their pick stays for the next visit, and the server renders the page in it
  function pickLanguage(next: Language) {
    setLang(next)
    document.documentElement.lang = next
    document.cookie = `${VISITOR_LANGUAGE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  }

  async function join(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const cleanEmail = email.trim()
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(t('Please enter your name and a valid email.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: cleanEmail, website, lang }),
      })
      if (res.ok) setJoined(cleanEmail)
      else setError(t(res.status === 400 ? 'Please enter your name and a valid email.' : 'Something went wrong. Please try again.'))
    } catch {
      setError(t('Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const units: [number | null, string][] = [
    [left === null ? null : Math.floor(left / 86400), t('Days')],
    [left === null ? null : Math.floor(left / 3600) % 24, t('Hours')],
    [left === null ? null : Math.floor(left / 60) % 60, t('Minutes')],
    [left === null ? null : left % 60, t('Seconds')],
  ]

  const features = [
    { icon: Target, title: t('Plan your days'), text: t('Goals, a day planner, habits and reminders in one place.') },
    { icon: BookOpen, title: t('Grow in faith'), text: t('Bible reading, prayer and reflection, every day.') },
    { icon: HeartHandshake, title: t('Grow together'), text: t('Share your progress with your partner and keep each other on track.') },
  ]

  const field = 'w-full rounded-2xl border border-black/10 dark:border-white/15 bg-background px-4 py-3 text-base outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30'

  return (
    <main className="min-h-screen bg-[#F7F5FB] dark:bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-5 flex items-center justify-between">
          <Link href="/" className="text-xl font-black tracking-tighter text-foreground">
            MASTERY<span className="text-violet-500">.</span>
          </Link>
          {/* English or French */}
          <div className="flex rounded-full bg-violet-500/10 p-0.5 text-[11px] font-bold" role="group" aria-label={t('Language')}>
            {(['en', 'fr'] as const).map(l => (
              <button key={l} type="button" onClick={() => pickLanguage(l)} aria-pressed={lang === l} lang={l}
                className={`rounded-full px-2.5 py-1 transition-colors ${lang === l ? 'bg-violet-600 text-white' : 'text-violet-700 dark:text-violet-300 hover:text-violet-900 dark:hover:text-white'}`}>
                {l === 'en' ? 'EN' : 'FR'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-[2rem] bg-background shadow-xl">
          <header className="bg-gradient-to-br from-violet-600 to-indigo-700 px-6 py-8 text-white sm:px-8">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <CalendarDays className="h-3.5 w-3.5" />
              {t(launched ? 'Out since {date}' : 'Launching {date}', { date: launchDate(lang) })}
            </p>
            <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">
              {launched ? t('The Mastery app is here!') : t('The Mastery app is almost here')}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-white/85">
              {t('Plan your days, reach your goals and grow in faith, with your partner beside you. Coming to Android and iPhone.')}
            </p>

            {!launched && (
              <div className="mt-6 grid grid-cols-4 gap-2" aria-label={t('Time until launch')}>
                {units.map(([value, label]) => (
                  <div key={label} className="rounded-2xl bg-white/15 px-1 py-3 text-center">
                    <p className="text-2xl font-bold tabular-nums sm:text-3xl">{value === null ? '–' : String(value).padStart(2, '0')}</p>
                    <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-white/75">{label}</p>
                  </div>
                ))}
              </div>
            )}
          </header>

          <section className="px-6 py-7 sm:px-8">
            {launched ? (
              <div className="text-center">
                <p className="text-muted-foreground">{t('Find Mastery on Google Play and the App Store, or use it on the web.')}</p>
                <Link href="/auth/sign-up"
                  className="mt-5 inline-block rounded-2xl bg-violet-600 px-6 py-3 font-semibold text-white transition hover:bg-violet-500">
                  {t('Create your account')}
                </Link>
              </div>
            ) : joined ? (
              <div className="text-center" role="status">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15">
                  <Check className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="mt-4 text-xl font-bold">{t("You're on the list!")}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t('We will email {email} the day the app launches.', { email: joined })}
                </p>
              </div>
            ) : (
              <form onSubmit={join} noValidate>
                <h2 className="text-lg font-bold">{t('Join the waitlist')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('Be the first to know when the app launches.')}</p>
                <div className="mt-5 space-y-3">
                  <label className="block">
                    <span className="sr-only">{t('Your name')}</span>
                    <input className={field} value={name} onChange={e => setName(e.target.value)} placeholder={t('Your name')}
                      autoComplete="name" maxLength={120} required />
                  </label>
                  <label className="block">
                    <span className="sr-only">{t('Your email')}</span>
                    <input className={field} type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder={t('Your email')} autoComplete="email" maxLength={254} required />
                  </label>
                  {/* A field people never see: only robots fill it in */}
                  <input type="text" name="website" value={website} onChange={e => setWebsite(e.target.value)}
                    tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                </div>
                {error && <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400" role="alert">{error}</p>}
                <button type="submit" disabled={busy}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-6 py-3.5 font-semibold text-white transition hover:bg-violet-500 disabled:opacity-70">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy ? t('Joining…') : t('Join the waitlist')}
                </button>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  {t('We only use your email to tell you about the launch.')}{' '}
                  <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">{t('Privacy Policy')}</Link>
                </p>
              </form>
            )}
          </section>
        </div>

        {!launched && (
          <p className="mt-4 rounded-3xl bg-background px-5 py-4 text-center text-sm text-muted-foreground shadow-sm">
            {t("Don't want to wait? Mastery already works on the web.")}{' '}
            <Link href="/auth/sign-up" className="font-semibold text-violet-600 dark:text-violet-400 hover:underline">{t('Start free on the web')}</Link>
          </p>
        )}

        <ul className="mt-6 space-y-3">
          {features.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-4 rounded-3xl bg-background p-5 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10">
                <Icon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              </span>
              <span>
                <span className="block font-bold">{title}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          {t('Already have an account?')}{' '}
          <Link href="/auth/login" className="font-semibold text-violet-600 dark:text-violet-400 hover:underline">{t('Sign in')}</Link>
        </p>
        <p className="mt-3 pb-4 text-center text-sm">
          <Link href="/" className="text-muted-foreground hover:text-foreground hover:underline">{t('Back to the home page')}</Link>
        </p>
      </div>
    </main>
  )
}
