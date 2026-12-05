import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { translate, type Language } from '@/lib/i18n'
import { isCardId, type CardRow } from '@/lib/card'
import { PublicCard } from '@/components/card/PublicCard'

// The public business card: what someone sees after scanning the QR code.
// They are usually not signed in, so the page reads the card as a visitor and
// speaks the language of their browser.

type Props = { params: Promise<{ id: string }> }

async function loadCard(id: string): Promise<CardRow | null> {
  if (!isCardId(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_cards')
    .select('user_id, name, business_title, email, phone, linkedin, avatar_url')
    .eq('user_id', id)
    .maybeSingle()
  if (error) console.error('Business card read failed:', error.message)
  return (data as CardRow | null) ?? null
}

async function visitorLanguage(): Promise<Language> {
  const accept = (await headers()).get('accept-language') ?? ''
  return accept.toLowerCase().startsWith('fr') ? 'fr' : 'en'
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const card = await loadCard(id)
  return {
    title: card ? `${card.name}${card.business_title ? ` · ${card.business_title}` : ''}` : 'Mastery',
    robots: { index: false, follow: false },
  }
}

export default async function CardPage({ params }: Props) {
  const { id } = await params
  const [card, lang] = await Promise.all([loadCard(id), visitorLanguage()])
  const t = (text: string) => translate(lang, text)

  if (!card) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F7F5FB] dark:bg-background p-6">
        <div className="w-full max-w-sm rounded-3xl bg-background p-8 text-center shadow-sm">
          <p className="text-lg font-bold">{t('Card not found')}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('This card may have been removed, or the link is incomplete.')}</p>
        </div>
      </main>
    )
  }

  return <PublicCard card={card} t={t} />
}
