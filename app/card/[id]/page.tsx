import type { Metadata } from 'next'
import { translate } from '@/lib/i18n'
import { loadCard, requestOrigin, visitorLanguage } from '@/lib/cardServer'
import { PublicCard } from '@/components/card/PublicCard'

// The public business card: what someone sees after scanning the QR code or
// opening a shared link. They are usually not signed in, so the page reads the
// card as a visitor and speaks the language of their browser.

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const [card, origin, lang] = await Promise.all([loadCard(id), requestOrigin(), visitorLanguage()])
  if (!card) return { title: 'Mastery', robots: { index: false, follow: false } }

  const t = (text: string) => translate(lang, text)
  const title = card.business_title ? `${card.name} · ${card.business_title}` : card.name
  const description = t('Tap to see my contact details and save me to your contacts.')
  const url = `${origin}/card/${card.user_id}`
  // The version makes apps fetch the picture again after the card changes
  const version = card.updated_at ? `?v=${encodeURIComponent(card.updated_at)}` : ''
  const image = { url: `${url}/image${version}`, width: 1200, height: 630, alt: card.name }

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: 'profile', title, description, url, siteName: 'Mastery', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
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
