import { displayLink, type CardRow } from '@/lib/card'

// The picture apps show when a business card link is shared (WhatsApp,
// iMessage, LinkedIn…): the person's photo, name and title. Rendered by
// next/og, so every box with more than one child needs display:flex.

export const CARD_IMAGE_SIZE = { width: 1200, height: 630 }

// The built-in font has only a regular weight. Geist in regular and bold, for
// just the letters the image uses, comes from Google Fonts; without it every
// line falls back to the built-in regular.
export async function cardImageFonts(text: string) {
  try {
    const css = await (await fetch(
      `https://fonts.googleapis.com/css2?family=Geist:wght@400;700&text=${encodeURIComponent(text)}`,
      { signal: AbortSignal.timeout(3000) },
    )).text()
    const faces = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?src:\s*url\((.+?)\)\s*format\('(?:opentype|truetype)'\)/g)]
    if (faces.length < 2) return []
    return await Promise.all(faces.map(async ([, weight, src]) => ({
      name: 'Geist',
      data: await (await fetch(src, { signal: AbortSignal.timeout(3000) })).arrayBuffer(),
      weight: (Number(weight) === 700 ? 700 : 400) as 400 | 700,
      style: 'normal' as const,
    })))
  } catch {
    return []
  }
}

// Every letter the image draws, for cardImageFonts
export const cardImageText = (card: CardRow, cta: string) =>
  [card.name, initials(card.name), card.business_title, contactLine(card), cta].join(' ')

const contactLine = (card: CardRow) =>
  card.website ? displayLink(card.website) : card.email || card.phone || ''

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '?'

export function CardImage({ card, photo, cta }: { card: CardRow; photo: string | null; cta: string }) {
  const contact = contactLine(card)
  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex', alignItems: 'center', padding: '0 88px',
      background: 'linear-gradient(135deg, #6D28D9 0%, #4338CA 100%)', color: '#FBFAFF', fontFamily: 'Geist', fontWeight: 400,
    }}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" width={340} height={340}
          style={{ width: 340, height: 340, borderRadius: 170, objectFit: 'cover', border: '10px solid rgba(255,255,255,0.85)' }} />
      ) : (
        <div style={{
          width: 340, height: 340, borderRadius: 170, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(255,255,255,0.15)', border: '10px solid rgba(255,255,255,0.85)', fontSize: 140, fontWeight: 700,
        }}>{initials(card.name)}</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 72, flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: card.name.length > 22 ? 60 : 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1 }}>{card.name}</div>
        {card.business_title && (
          <div style={{ fontSize: 38, marginTop: 18, color: '#E4DEFA', lineHeight: 1.25 }}>{card.business_title}</div>
        )}
        {contact && <div style={{ fontSize: 30, marginTop: 28, color: '#CFC6F2' }}>{contact}</div>}
        <div style={{ display: 'flex', marginTop: 44 }}>
          <div style={{
            display: 'flex', background: '#FBBF24', color: '#1E1B4B', fontSize: 30, fontWeight: 700,
            padding: '16px 32px', borderRadius: 999,
          }}>{cta}</div>
        </div>
      </div>
    </div>
  )
}
