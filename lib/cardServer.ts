import { cookies, headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { languageFromHeader, VISITOR_LANGUAGE_COOKIE, type Language } from '@/lib/i18n'
import { isCardId, type CardRow } from '@/lib/card'

// Server side of the public business card: reading a card as a visitor, the
// address the visitor used, and the visitor's language.

export async function loadCard(id: string): Promise<CardRow | null> {
  if (!isCardId(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_cards')
    .select('user_id, name, business_title, email, phone, linkedin, website, avatar_url, updated_at')
    .eq('user_id', id)
    .maybeSingle()
  if (error) console.error('Business card read failed:', error.message)
  return (data as CardRow | null) ?? null
}

// The address the link was opened on (the app's own domain), so link previews
// point at an image WhatsApp and others can fetch, not at a protected
// deployment address
export async function requestOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

// The language they picked on a public page, otherwise their browser's
export async function visitorLanguage(): Promise<Language> {
  const picked = (await cookies()).get(VISITOR_LANGUAGE_COOKIE)?.value
  if (picked === 'fr' || picked === 'en') return picked
  return languageFromHeader((await headers()).get('accept-language'))
}
