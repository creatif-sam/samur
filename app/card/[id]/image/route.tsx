import { ImageResponse } from 'next/og'
import { translate } from '@/lib/i18n'
import { CardImage, CARD_IMAGE_SIZE, cardImageText, cardImageFonts } from '@/components/card/CardImage'
import { loadCard, visitorLanguage } from '@/lib/cardServer'

// The link preview picture of a business card (see CardImage)

const MAX_PHOTO_BYTES = 4 * 1024 * 1024

// The image renderer reads PNG and JPEG; anything else falls back to initials
async function photoData(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    if (!res.ok || !['image/png', 'image/jpeg', 'image/jpg'].includes(type)) return null
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength > MAX_PHOTO_BYTES) return null
    return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`
  } catch {
    return null
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [card, lang] = await Promise.all([loadCard(id), visitorLanguage()])
  if (!card) return new Response('Not found', { status: 404 })

  const cta = translate(lang, 'Save my contact')
  const [photo, fonts] = await Promise.all([photoData(card.avatar_url), cardImageFonts(cardImageText(card, cta))])
  return new ImageResponse(
    <CardImage card={card} photo={photo} cta={cta} />,
    { ...CARD_IMAGE_SIZE, fonts, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } },
  )
}
