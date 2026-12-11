import { translate, type Language, type Vars } from '@/lib/i18n'

// Wording and formatting for emails, in the reader's language (user_metadata.language).
// Server code has no app language set, so emails translate explicitly.

export type Tr = (text: string, vars?: Vars) => string

export const emailLanguage = (meta: Record<string, unknown> | null | undefined): Language => (meta?.language === 'fr' ? 'fr' : 'en')

export function translator(lang: Language): Tr {
  return (text, vars) => translate(lang, text, vars)
}

export const localeOf = (lang: Language) => (lang === 'fr' ? 'fr-FR' : 'en-GB')

// "1h 30m" in English, "1 h 30" in French
export function fmtMinutes(mins: number, lang: Language) {
  const m = Math.round(mins)
  const hrs = Math.floor(m / 60)
  const rest = m % 60
  if (lang === 'fr') return m < 60 ? `${m} min` : rest ? `${hrs} h ${String(rest).padStart(2, '0')}` : `${hrs} h`
  return m < 60 ? `${m}m` : rest ? `${hrs}h ${rest}m` : `${hrs}h`
}

// "49%" in English, "49 %" in French
export const fmtPct = (n: number, lang: Language) => (lang === 'fr' ? `${n} %` : `${n}%`)
