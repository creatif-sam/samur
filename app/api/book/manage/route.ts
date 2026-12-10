import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cancelAndTell } from '@/lib/booking/cancel'
import type { BookingRow } from '@/lib/booking/server'

// A guest cancels from the link in their confirmation email. The secret token in
// that link is what proves it is them.
const UUID = /^[0-9a-f-]{36}$/i

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { id?: unknown; token?: unknown } | null
  const id = String(body?.id ?? '')
  const token = String(body?.token ?? '')
  if (!UUID.test(id) || !UUID.test(token)) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const service = createServiceClient()
  const { data } = await service.from('bookings').select('*').eq('id', id).eq('manage_token', token).maybeSingle()
  const booking = data as BookingRow | null
  if (!booking) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (booking.status === 'cancelled') return NextResponse.json({ ok: true })
  if (new Date(booking.start_at).getTime() < Date.now()) return NextResponse.json({ error: 'past' }, { status: 409 })

  await cancelAndTell(service, booking, 'guest')
  return NextResponse.json({ ok: true })
}
