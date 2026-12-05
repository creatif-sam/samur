import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isCardId, toVCard, vcardFileName } from '@/lib/card'

// "Save contact" on a public business card: the card as a .vcf file, which
// phones open straight into their contacts app.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isCardId(id)) return new NextResponse('Not found', { status: 404 })

  const supabase = await createClient()
  const { data: card } = await supabase
    .from('business_cards')
    .select('name, business_title, email, phone, linkedin, website')
    .eq('user_id', id)
    .maybeSingle()
  if (!card) return new NextResponse('Not found', { status: 404 })

  const url = new URL(`/card/${id}`, request.url).toString()
  const body = toVCard({
    name: card.name ?? '', business_title: card.business_title ?? '',
    email: card.email ?? '', phone: card.phone ?? '', linkedin: card.linkedin ?? '', website: card.website ?? '', url,
  })
  const file = vcardFileName(card.name ?? '')
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="contact.vcf"; filename*=UTF-8''${encodeURIComponent(file)}`,
      'Cache-Control': 'no-store',
    },
  })
}
