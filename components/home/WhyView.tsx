'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Copy, Pencil, Plus } from 'lucide-react'
import { useTranslation } from '@/contexts/TranslationContext'
import { createClient } from '@/lib/supabase/client'
import { appLocale } from '@/lib/i18n'
import { EMPTY_THEMES, currentMonthTheme, loadThemes, themeSpan, type Themes } from '@/lib/themes'
import { loadLifeStatement, type LifeStatement } from '@/lib/lifeStatement'
import { FALLBACK_VERSE, loadDailyVerse, type DailyVerse } from '@/lib/dailyVerse'
import { LifeStatementEditor } from '@/components/goals/LifeStatementCard'

const THEMES_AT = '/protected/profile'

// The quiet side of Home: your themes, your life statement and the verse of the day
export default function WhyView({ userId, onTheme }: { userId: string | null; onTheme: (theme: string) => void }) {
  const { tr } = useTranslation()
  const [themes, setThemes] = useState<Themes>(EMPTY_THEMES)
  const [life, setLife] = useState<LifeStatement | null>(null)
  const [lifeReady, setLifeReady] = useState(true)
  const [verse, setVerse] = useState<DailyVerse | null>(null)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()
    ;(async () => {
      const [t, l] = await Promise.all([loadThemes(supabase, userId), loadLifeStatement(supabase, userId)])
      setThemes(t.themes)
      onTheme(t.themes.yearTheme)
      setLife(l.life)
      setLifeReady(l.ready)
    })()
  }, [userId, onTheme])

  useEffect(() => { loadDailyVerse().then(setVerse, () => setVerse(FALLBACK_VERSE)) }, [])

  if (!userId || !life) return null

  const { yearTheme, yearScripture } = themes
  const month = currentMonthTheme(themes)
  const monthName = new Date().toLocaleDateString(appLocale(), { month: 'long' })

  async function copyVerse() {
    if (!verse) return
    try {
      await navigator.clipboard.writeText(`${verse.text} - ${verse.ref}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked: nothing copied, nothing claimed */ }
  }

  const editThemes = <Link href={THEMES_AT} aria-label={tr('Edit your themes')} className={ICON}><Pencil className="h-4 w-4" /></Link>
  const editLife = <button onClick={() => setEditing(true)} aria-label={tr('Edit life mission and vision')} className={ICON}><Pencil className="h-4 w-4" /></button>

  return (
    <div className="pt-3">
      <Part first label={tr('Theme of the Year · {year}', { year: themeSpan(themes.themeYear, themes.themeStart).year })} action={yearTheme ? editThemes : null}>
        {yearTheme ? (
          <>
            <p className={`text-balance break-words font-bold tracking-tight ${yearTheme.length > 80 ? 'text-2xl' : yearTheme.length > 40 ? 'text-[32px] leading-[1.1]' : 'text-[44px] leading-[1.04]'}`}>{yearTheme}</p>
            {yearScripture && <Ref>{yearScripture}</Ref>}
          </>
        ) : <Add href={THEMES_AT}>{tr('Choose your theme for the year')}</Add>}
      </Part>

      <Part label={tr('Theme of the Month · {currentMonth}', { currentMonth: monthName })} action={month.theme ? editThemes : null}>
        {month.theme ? (
          <>
            <p className="break-words text-2xl font-semibold leading-tight tracking-tight">{month.theme}</p>
            {month.scripture && <Ref>{month.scripture}</Ref>}
          </>
        ) : <Add href={THEMES_AT}>{tr('Choose your theme for the month')}</Add>}
      </Part>

      {!life.mission && !life.vision ? (
        <Part label={tr('Life mission & vision')}><Add onClick={() => setEditing(true)}>{tr('Write your life mission and vision')}</Add></Part>
      ) : (
        <>
          <Part label={tr('Life mission')} action={life.mission ? editLife : null}>
            {life.mission ? <Words>{life.mission}</Words> : <Add onClick={() => setEditing(true)}>{tr('Add your {toLowerCase}', { toLowerCase: tr('Mission').toLowerCase() })}</Add>}
          </Part>
          <Part label={tr('Life vision')} action={life.vision ? editLife : null}>
            {life.vision ? <Words>{life.vision}</Words> : <Add onClick={() => setEditing(true)}>{tr('Add your {toLowerCase}', { toLowerCase: tr('Vision').toLowerCase() })}</Add>}
          </Part>
        </>
      )}

      {verse && (
        <Part
          label={copied ? tr('Copied!') : tr('Verse of the day')}
          action={<button onClick={copyVerse} aria-label={tr('Copy Scripture')} className={ICON}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>}
        >
          <Words>“{verse.text}”</Words>
          <Ref>{verse.ref}</Ref>
        </Part>
      )}

      <LifeStatementEditor
        open={editing}
        initial={life}
        userId={userId}
        ready={lifeReady}
        onClose={() => setEditing(false)}
        onSaved={next => { setLife(next); setEditing(false) }}
      />
    </div>
  )
}

const ICON = '-my-3 -mr-3 grid h-11 w-11 shrink-0 place-items-center rounded-full text-indigo-200 hover:bg-white/10'

function Part({ label, action, first, children }: { label: string; action?: ReactNode; first?: boolean; children: ReactNode }) {
  return (
    <section className={`flex flex-col gap-2 py-5 ${first ? '' : 'border-t border-white/25'}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] text-indigo-200" aria-live="polite">{label}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

const Words = ({ children }: { children: ReactNode }) => <p className="whitespace-pre-line break-words font-serif text-xl leading-relaxed">{children}</p>
const Ref = ({ children }: { children: ReactNode }) => <p className="break-words text-base font-semibold text-amber-300">{children}</p>

function Add({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  const look = 'flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-white/40 px-4 text-left text-base font-semibold'
  const body = <>{children}<Plus className="h-5 w-5 shrink-0 text-amber-300" aria-hidden /></>
  return href ? <Link href={href} className={look}>{body}</Link> : <button onClick={onClick} className={look}>{body}</button>
}
